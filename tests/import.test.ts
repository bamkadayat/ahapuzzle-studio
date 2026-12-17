import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { IMPORT_INSTRUCTIONS } from "@/lib/import-instructions";
import { fingerprint } from "@/server/content/fingerprint";
import { ContentInput } from "@/server/content/input";
import { getOriginal } from "@/server/content/queries";
import { createContent, updateContent } from "@/server/content/service";
import { readImport } from "@/server/import/format";
import { previewImport, saveImport } from "@/server/import/service";
import { createTestDb } from "./test-db";

const item = (change: object = {}) => ({
  format: "post", language: "en", title: "Largest planet", category: "quiz", type: "multiple_choice", difficulty: "easy",
  question: "Which planet is the largest?", options: [{ text: "Mars", correct: false }, { text: "Jupiter", correct: true }],
  answer: "Jupiter", explanation: "", caption: "Do you know?", hashtags: ["#AhaPuzzle", "Space"], ...change,
});
const reel = item({
  format: "reel", language: "nb", title: "Gåte", type: "riddle", question: "Hva svarer på alle språk?", answer: "Et ekko", options: undefined,
  script: { hook: "Klarer du den?", scenes: [{ narration: "Hva er jeg?", seconds: 2.5 }, { visual: "Fjell", onScreenText: "Ekko" }] },
});
const block = (...items: unknown[]) => JSON.stringify({ ahapuzzle: 1, items }, null, 2);
function read(text: string) {
  const result = readImport(text);
  if (!result.ok) throw new Error(result.error);
  return result.items;
}
const one = (change: object) => read(block(item(change)))[0];
const error = (text: string) => {
  const result = readImport(text);
  return result.ok ? "" : result.error;
};

describe("reading a paste", () => {
  it("accepts the example in the instructions", () => {
    const items = read(IMPORT_INSTRUCTIONS.slice(IMPORT_INSTRUCTIONS.indexOf("Example\n")));
    expect(items.map((i) => [i.problems, i.ignored])).toEqual([[[], []], [[], []]]);
    expect(items.map((i) => [i.content!.format, i.content!.language])).toEqual([["POST", "EN"], ["REEL", "NO"]]);
  });

  it("finds the block between other text, and when the key isn't first", () => {
    const text = `Here {you} go!\n\`\`\`json\n${block(item())}\n\`\`\`\nShall I make {more}?`;
    expect(read(text)[0].content?.title).toBe("Largest planet");
    expect(read(`json\nCopy code\n${block(item())}`)[0].content).not.toBeNull();
    expect(read(JSON.stringify({ items: [item()], ahapuzzle: 1 }))[0].content).not.toBeNull();
    expect(one({ caption: 'Say "ahapuzzle": } ``` {' }).content?.caption).toBe('Say "ahapuzzle": } ``` {');
  });

  it.each([
    ["no block", "Here is a riddle", /no AhaPuzzle block/],
    ["two blocks", block(item()) + block(item()), /more than one/],
    ["a cut-off block", block(item()).slice(0, -20), /incomplete or damaged/],
    ["curly quotes", block(item()).replaceAll('"Jupiter"', "“Jupiter”"), /incomplete or damaged/],
    ["another version", block(item()).replace('"ahapuzzle": 1', '"ahapuzzle": 2'), /format 2/],
    ["no items", block(), /no items/],
    ["too many items", block(...Array(21).fill(item())), /21 items/],
    ["too much text", block(item()) + " ".repeat(200_000), /too long/],
  ])("explains %s", (_name, text, message) => expect(error(text)).toMatch(message));

  it("stays quick with hostile brackets", () => {
    const start = performance.now();
    expect(error('"ahapuzzle":' + "{".repeat(190_000) + "}")).toMatch(/damaged/);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it.each([
    [{ title: " " }, "title: Add a title."],
    [{ language: undefined }, "language: Use one of: en, no."],
    [{ language: "sv" }, "language: Use one of: en, no."],
    [{ category: "sport" }, "category: Use one of: visual, quiz, logic, observation."],
    [{ question: "x".repeat(501) }, "question: Use 500 characters or fewer."],
    [{ question: { $ne: "" } }, "question: Use text."],
    [{ hashtags: ["<script>"] }, "hashtags: Use only letters, numbers and underscores in hashtags."],
    [{ options: [{ text: "a" }, { text: "b" }] }, "options: Mark one option with text as correct."],
    [{ script: { hook: "x", scenes: [] } }, "script: Only a reel can have a script. Change the format to reel."],
    [{ format: "reel", script: { scenes: [{ seconds: -1 }] } }, "script scenes 1 seconds: Use more than 0 seconds."],
  ])("names the problem in %j", (change, problem) => {
    const result = one(change);
    expect(result.content).toBeNull();
    expect(result.problems).toEqual([problem]);
  });

  it("keeps good items next to broken ones", () => {
    expect(read(block(item(), "nonsense", null, [])).map((i) => [i.content !== null, i.title])).toEqual([
      [true, "Largest planet"], [false, "Item 2"], [false, "Item 3"], [false, "Item 4"],
    ]);
  });

  it("is relaxed about spelling, and reports what it skips", () => {
    const result = one({ type: "Multiple choice", language: "Norwegian", explanation: null, hashtags: "#a b", status: "approved", approvedAt: "now" });
    expect(result.content).toMatchObject({ type: "MULTIPLE_CHOICE", language: "NO", explanation: "", hashtags: "#a #b" });
    expect(result.content).not.toHaveProperty("status");
    expect(result.ignored).toEqual(["status", "approvedAt"]);
  });
});

describe("fingerprint", () => {
  const of = (question: string, answer = "x", title = "t") => fingerprint({ title, question, answer });
  it("ignores capitals, spaces and punctuation, but not signs and emoji", () => {
    expect(of("What's  next?")).toBe(of("what’s NEXT"));
    expect(of("2 + 2?")).not.toBe(of("2 × 2?"));
    expect(of("🍎 + 🍎")).not.toBe(of("🍌 + 🍌"));
    expect(of("a", "b")).not.toBe(of("a b", ""));
    expect(of("Gåte på norsk")).not.toBe(of("Gate pa norsk"));
    expect(of("???")).not.toBe(of("!!!"));
  });
  it("uses the title when there is no question", () => expect(of("", "x", "One")).not.toBe(of("", "x", "Two")));
});

describe("saving", () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  const queries: string[] = [];
  beforeAll(async () => void (t = await createTestDb({ onQuery: (sql) => queries.push(sql) })));
  afterAll(() => t.close());
  beforeEach(async () => {
    await t.prisma.contentImport.deleteMany();
    await t.prisma.content.deleteMany();
    await t.prisma.activityLog.deleteMany();
  });
  const save = (text: string, positions: number[] = [0], duplicateOk = false, importKey: string = randomUUID()) =>
    saveImport(t.prisma, { importKey, text, choices: positions.map((position) => ({ position, duplicateOk })) });
  const all = () => t.prisma.content.findMany({ include: { options: { orderBy: { position: "asc" } }, script: { include: { scenes: { orderBy: { position: "asc" } } } }, imported: true } });
  async function saved(...args: Parameters<typeof save>) {
    const result = await save(...args);
    if (typeof result === "string") throw new Error(result);
    return result.ids;
  }
  const duplicateOf = async (text: string, position = 0) => {
    const result = await previewImport(t.prisma, text);
    return result.ok ? result.items[position].duplicate : result.error;
  };

  it("creates drafts with options, script, original text and a record", async () => {
    const ids = await saved(block(item(), reel), [0, 1]);
    const rows = await all();
    const [post, video] = ids.map((id) => rows.find((r) => r.id === id)!);
    expect(post).toMatchObject({ status: "DRAFT", approvedAt: null, origin: "CHATGPT", format: "POST", language: "EN", hashtags: "#AhaPuzzle #Space", script: null });
    expect(post.options.map((o) => [o.text, o.isCorrect])).toEqual([["Mars", false], ["Jupiter", true]]);
    expect(JSON.parse(post.imported!.original)).toEqual(item());
    expect(video).toMatchObject({
      status: "DRAFT", format: "REEL", language: "NO",
      script: { hook: "Klarer du den?", scenes: [{ narration: "Hva er jeg?", seconds: 2.5 }, { visual: "Fjell", onScreenText: "Ekko", seconds: null }] },
    });
    expect((await t.prisma.activityLog.findMany()).map((a) => [a.action, a.contentTitle]).sort()).toEqual([
      ["Imported from ChatGPT", "Gåte"], ["Imported from ChatGPT", "Largest planet"],
    ]);
  });

  it("can't be talked into approving, publishing or changing something", async () => {
    const [id] = await saved(block(item()));
    const before = await t.prisma.content.findUniqueOrThrow({ where: { id } });
    const hostile = item({ id, status: "PUBLISHED", approvedAt: new Date(), origin: "MANUAL", scheduledAt: "now", title: `'); DROP TABLE "Content"; --`, question: "New" });
    await saved(block(hostile));
    const rows = await all();
    expect(rows.every((r) => r.status === "DRAFT" && r.approvedAt === null && r.origin === "CHATGPT")).toBe(true);
    expect(rows.map((r) => r.title)).toContain(`'); DROP TABLE "Content"; --`);
    expect(await t.prisma.content.findUniqueOrThrow({ where: { id } })).toEqual(before);
    expect(await t.prisma.scheduledPost.count()).toBe(0);
  });

  it("only ever adds rows", async () => {
    queries.length = 0;
    await saved(block(item(), reel), [0, 1]);
    expect(queries.filter((q) => /^\s*(UPDATE|DELETE|REPLACE)/i.test(q))).toEqual([]);
    expect(queries.filter((q) => /^\s*INSERT/i.test(q))).toHaveLength(6);
  });

  it("saves a double click once", async () => {
    const key = randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => save(block(item()), [0], false, key)));
    expect(new Set(results.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(await save(block(item()), [0], false, key)).toEqual(results[0]);
    expect(await t.prisma.content.count()).toBe(1);
  });

  it("saves nothing when one choice is broken, missing or a duplicate", async () => {
    expect(await save(block(item(), item({ title: "" })), [0, 1])).toBe("invalid");
    expect(await save(block(item()), [0, 5])).toBe("invalid");
    expect(await save("changed", [0])).toBe("invalid");
    expect(await save(block(item(), item({ title: "Twin" })), [0, 1])).toBe("duplicate");
    expect(await t.prisma.content.count()).toBe(0);
    expect(await t.prisma.contentImport.count()).toBe(0);
  });

  it("warns about what exists, even after an edit or delete, and never overwrites", async () => {
    const [id] = await saved(block(item()));
    const again = block(item({ title: "Other title", question: "WHICH planet is the largest" }));
    expect(await duplicateOf(again)).toEqual({ where: "studio", contentId: id, title: "Largest planet", status: "DRAFT" });

    const { updatedAt: version } = await t.prisma.content.findUniqueOrThrow({ where: { id } });
    const edited = ContentInput.parse({ ...item(), format: "POST", language: "EN", script: null, category: "QUIZ", type: "RIDDLE", difficulty: "EASY", title: "Mine", question: "My own words", hashtags: "", imageId: null, options: [] });
    expect(await updateContent(t.prisma, { id, version, content: edited })).toBeNull();
    expect(await duplicateOf(again)).toMatchObject({ where: "studio", title: "Mine" });
    expect(await save(again)).toBe("duplicate");

    await saved(again, [0], true);
    expect((await t.prisma.content.findUniqueOrThrow({ where: { id } })).question).toBe("My own words");
    expect(await t.prisma.content.count()).toBe(2);

    await t.prisma.content.deleteMany();
    expect(await duplicateOf(again)).toEqual({ where: "deleted" });
  });

  it("keeps the origin and original of an edited reel", async () => {
    const [id] = await saved(block(reel));
    const { updatedAt: version } = await t.prisma.content.findUniqueOrThrow({ where: { id } });
    const edited = ContentInput.parse({ ...item(), format: "REEL", language: "NO", script: { hook: "Ny hook", scenes: [] }, category: "LOGIC", type: "RIDDLE", difficulty: "EASY", title: "Ny", hashtags: "", imageId: null, options: [] });
    expect(await updateContent(t.prisma, { id, version, content: edited })).toBeNull();
    const [row] = await all();
    expect(row).toMatchObject({ title: "Ny", format: "REEL", language: "NO", origin: "CHATGPT", script: { hook: "Ny hook", scenes: [] } });
    expect(JSON.parse(row.imported!.original)).toMatchObject({ title: "Gåte", script: { hook: "Klarer du den?" } });
    expect(JSON.parse((await getOriginal(t.prisma, id))!).title).toBe("Gåte");
    expect(await getOriginal(t.prisma, "nope")).toBeNull();
  });

  it("also finds manual content, and repeats inside one paste", async () => {
    const manual = ContentInput.parse({ ...item(), format: "POST", language: "EN", script: null, category: "QUIZ", type: "RIDDLE", difficulty: "EASY", hashtags: "", imageId: null, options: [] });
    await createContent(t.prisma, manual);
    expect(await duplicateOf(block(item()))).toMatchObject({ where: "studio", title: "Largest planet" });
    const other = item({ question: "Another?" });
    expect(await duplicateOf(block(other, item({ title: "B", question: "another" })), 1)).toEqual({ where: "paste", position: 0 });
    expect(await duplicateOf(block(item({ title: "" }), item({ title: "", answer: "y" })), 1)).toBeNull();
  });

  it("looks duplicates up through indexes", async () => {
    for (const table of ["Content", "ContentImport"]) {
      const plan = await t.raw.execute({ sql: `EXPLAIN QUERY PLAN SELECT id FROM "${table}" WHERE fingerprint IN (?, ?)`, args: ["a", "b"] });
      expect(String(plan.rows[0].detail)).toContain(`${table}_fingerprint_idx`);
    }
  });
});
