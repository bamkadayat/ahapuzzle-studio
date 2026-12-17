import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ContentInput } from "@/server/content/input";
import { createContent, deleteContent, updateContent } from "@/server/content/service";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => void (t = await createTestDb()));
afterAll(() => t.close());
beforeEach(async () => {
  await t.prisma.content.deleteMany();
  await t.prisma.activityLog.deleteMany();
});

const raw = {
  title: "  Which planet?  ",
  format: "POST",
  language: "EN",
  script: null,
  category: "QUIZ",
  type: "MULTIPLE_CHOICE",
  difficulty: "EASY",
  question: "",
  answer: "",
  explanation: "",
  caption: "",
  hashtags: "AhaPuzzle, #space  #SPACE",
  imageId: null,
  options: [
    { text: "Mars", isCorrect: false },
    { text: " Jupiter ", isCorrect: true },
    { text: "  ", isCorrect: false },
  ],
};
const input = (change: object = {}) => ContentInput.parse({ ...raw, ...change });
async function create(content: ContentInput): Promise<string> {
  const result = await createContent(t.prisma, content);
  if (typeof result === "string") throw new Error(result);
  return result.id;
}
const problem = (change: object) => ContentInput.safeParse({ ...raw, ...change }).error?.issues[0];
const load = (id: string) =>
  t.prisma.content.findUniqueOrThrow({ where: { id }, include: { options: { orderBy: { position: "asc" } } } });
const actions = async () => (await t.prisma.activityLog.findMany({ orderBy: { createdAt: "asc" } })).map((a) => a.action);

describe("checking input", () => {
  it("tidies text, hashtags and empty options", () => {
    expect(input()).toMatchObject({
      title: "Which planet?",
      hashtags: "#AhaPuzzle #space",
      options: [{ text: "Mars", isCorrect: false }, { text: "Jupiter", isCorrect: true }],
    });
    expect(input({ hashtags: "#Påske #日本 #हिन्दी" }).hashtags).toBe("#Påske #日本 #हिन्दी");
    expect(input({ hashtags: " " }).hashtags).toBe("");
  });

  it("drops options of other puzzle types, even broken ones", () => {
    expect(input({ type: "RIDDLE" }).options).toEqual([]);
    expect(input({ type: "RIDDLE", options: "nonsense" }).options).toEqual([]);
  });

  it("allows an unfinished draft", () => {
    expect(input({ hashtags: "", options: [{ text: "", isCorrect: true }, { text: "", isCorrect: false }] }).options).toEqual([]);
  });

  it.each([
    ["an empty title", { title: "   " }, "title"],
    ["a long title", { title: "x".repeat(121) }, "title"],
    ["a long caption", { caption: "x".repeat(2201) }, "caption"],
    ["an unknown category", { category: "SPORT" }, "category"],
    ["an unknown language", { language: "SV" }, "language"],
    ["a missing script", { script: undefined }, "script"],
    ["a missing field", { question: undefined }, "question"],
    ["a wrong type", { answer: { $ne: "" } }, "answer"],
    ["symbols in a hashtag", { hashtags: "#<script>" }, "hashtags"],
    ["no correct option", { options: [{ text: "Mars", isCorrect: false }] }, "options"],
    ["an empty correct option", { options: [{ text: "Mars", isCorrect: false }, { text: " ", isCorrect: true }] }, "options"],
    ["two correct options", { options: [{ text: "a", isCorrect: true }, { text: "b", isCorrect: true }] }, "options"],
    ["too many options", { options: Array.from({ length: 7 }, (_, i) => ({ text: "a", isCorrect: !i })) }, "options"],
  ])("refuses %s", (_name, change, field) => expect(problem(change)?.path).toEqual([field]));

  it("ignores fields the form doesn't have", () => {
    expect(input({ status: "PUBLISHED", approvedAt: new Date(), id: "mine" })).not.toHaveProperty("status");
  });
});

describe("saving", () => {
  it("creates a draft and records it", async () => {
    const draft = await load(await create(input()));
    expect(draft).toMatchObject({ status: "DRAFT", approvedAt: null, title: "Which planet?" });
    expect(draft.options.map((o) => o.text)).toEqual(["Mars", "Jupiter"]);
    expect(await actions()).toEqual(["Created"]);
  });

  it("replaces fields and options", async () => {
    const before = await load(await create(input()));
    const content = input({ title: "New", options: [{ text: "Venus", isCorrect: true }] });
    expect(await updateContent(t.prisma, { id: before.id, version: before.updatedAt, content })).toBeNull();
    const after = await load(before.id);
    expect(after).toMatchObject({ title: "New", status: "DRAFT" });
    expect(after.options.map((o) => o.text)).toEqual(["Venus"]);
    expect(await actions()).toEqual(["Created", "Edited"]);
  });

  it("saves, changes and removes a reel script, and reports the language", async () => {
    const scene = { narration: "Hva er jeg?", onScreenText: "", visual: "", seconds: 2.5 };
    const script = async () =>
      (await t.prisma.content.findFirstOrThrow({ include: { script: { include: { scenes: { orderBy: { position: "asc" } } } } } })).script;
    const reel = (value: unknown) => input({ format: "REEL", language: "NO", script: value });
    const id = await create(reel({ hook: " Klar? ", scenes: [scene, { ...scene, narration: " " }, { ...scene, narration: "B" }] }));
    expect(await load(id)).toMatchObject({ format: "REEL", language: "NO" });
    expect(await script()).toMatchObject({ hook: "Klar?", scenes: [{ position: 0, seconds: 2.5 }, { position: 1, narration: "B" }] });
    const save = async (content: ContentInput) => updateContent(t.prisma, { id, version: (await load(id)).updatedAt, content });
    expect(await save(reel({ hook: "Ny", scenes: [{ ...scene, narration: "C", seconds: null }] }))).toBeNull();
    expect(await script()).toMatchObject({ hook: "Ny", scenes: [{ position: 0, narration: "C", seconds: null }] });
    expect(await save(input())).toBeNull();
    expect(await script()).toBeNull();
    expect(await t.prisma.reelScene.count()).toBe(0);
    // Without a script before, and then with one.
    expect(await save(input())).toBeNull();
    expect(await save(reel({ hook: "Igjen", scenes: [] }))).toBeNull();
    expect((await script())?.hook).toBe("Igjen");
  });

  it("stores hostile text exactly as typed", async () => {
    const title = `'); DROP TABLE "Content"; -- <script>alert(1)</script>`;
    expect((await load(await create(input({ title })))).title).toBe(title);
  });

  it("returns approved content to draft and clears the approval", async () => {
    const id = await create(input());
    const { updatedAt } = await t.prisma.content.update({ where: { id }, data: { status: "APPROVED", approvedAt: new Date() } });
    expect(await updateContent(t.prisma, { id, version: updatedAt, content: input() })).toBeNull();
    expect(await load(id)).toMatchObject({ status: "DRAFT", approvedAt: null });
    expect(await actions()).toEqual(["Created", "Edited and returned to draft"]);
  });

  it.each(["SCHEDULED", "PUBLISHED"] as const)("never changes %s content", async (status) => {
    const id = await create(input());
    const { updatedAt } = await t.prisma.content.update({ where: { id }, data: { status } });
    expect(await updateContent(t.prisma, { id, version: updatedAt, content: input({ title: "Sneaky" }) })).toBe("locked");
    expect(await load(id)).toMatchObject({ title: "Which planet?", status });
  });

  it("keeps the newer version when an older one is saved, and records nothing", async () => {
    const { id, updatedAt: version } = await load(await create(input()));
    await updateContent(t.prisma, { id, version, content: input({ title: "Second tab" }) });
    expect(await updateContent(t.prisma, { id, version, content: input({ title: "First tab", options: [] }) })).toBe("changed");
    const after = await load(id);
    expect(after.title).toBe("Second tab");
    expect(after.options).toHaveLength(2);
    expect(await actions()).toEqual(["Created", "Edited"]);
  });

  it("lets only one of several simultaneous saves win", async () => {
    const { id, updatedAt: version } = await load(await create(input()));
    const results = await Promise.all(
      ["a", "b", "c", "d"].map((title) => updateContent(t.prisma, { id, version, content: input({ title }) })),
    );
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect((await load(id)).options).toHaveLength(2);
    expect(await actions()).toEqual(["Created", "Edited"]);
  });

  it("reports content that doesn't exist", async () => {
    expect(await updateContent(t.prisma, { id: "nope", version: new Date(), content: input() })).toBe("missing");
  });
});

describe("deleting", () => {
  it.each(["IDEA", "DRAFT", "READY_FOR_REVIEW", "APPROVED"] as const)("removes %s content but keeps its activity", async (status) => {
    const id = await create(input());
    await t.prisma.content.update({ where: { id }, data: { status } });
    expect(await deleteContent(t.prisma, id)).toBeNull();
    expect(await t.prisma.content.count()).toBe(0);
    expect(await t.prisma.contentOption.count()).toBe(0);
    const log = await t.prisma.activityLog.findMany({ orderBy: { createdAt: "asc" } });
    expect(log).toMatchObject([
      { action: "Created", contentId: null, contentTitle: "Which planet?" },
      { action: "Deleted", contentId: null, contentTitle: "Which planet?" },
    ]);
  });

  it.each(["SCHEDULED", "PUBLISHED"] as const)("never removes %s content, and records nothing", async (status) => {
    const id = await create(input());
    await t.prisma.content.update({ where: { id }, data: { status } });
    expect(await deleteContent(t.prisma, id)).toBe("locked");
    expect((await load(id)).options).toHaveLength(2);
    expect(await actions()).toEqual(["Created"]);
  });

  it("deletes only once when asked twice at the same time", async () => {
    const id = await create(input());
    const results = await Promise.all([deleteContent(t.prisma, id), deleteContent(t.prisma, id)]);
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect(await actions()).toEqual(["Created", "Deleted"]);
  });
});
