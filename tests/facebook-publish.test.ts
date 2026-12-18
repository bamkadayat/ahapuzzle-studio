import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { postText, publishableImage } from "@/lib/post-text";
import { ContentInput } from "@/server/content/input";
import { deleteContent, takeStep, updateContent } from "@/server/content/service";
import * as fb from "@/server/facebook/connection";
import { getPublishing, publish, settle, STALE_AFTER } from "@/server/facebook/publish";
import { fakeMeta, PAGE_TOKEN, SECRET, SETTINGS, USER_TOKEN } from "./fake-meta";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
let meta: ReturnType<typeof fakeMeta>;
const now = new Date("2026-12-18T09:00:00Z");
const at = (ms: number) => () => new Date(now.getTime() + ms);
const finished = {
  title: "Riddle", category: "LOGIC", type: "MULTIPLE_CHOICE", question: "What has keys?", answer: "A piano",
  caption: "Can you solve it?", hashtags: "#AhaPuzzle", status: "APPROVED",
} as const;
const options = { create: [{ position: 0, text: "A piano", isCorrect: true }, { position: 1, text: "A door", isCorrect: false }] };

beforeAll(async () => {
  t = await createTestDb();
  await t.prisma.admin.create({ data: { email: "a@example.com", passwordHash: "x" } });
});
afterAll(() => t.close());
beforeEach(async () => {
  for (const [name, value] of Object.entries(SETTINGS)) vi.stubEnv(name, value);
  meta = fakeMeta();
  vi.stubGlobal("fetch", meta.fetch);
  await t.prisma.$transaction([
    t.prisma.publishAttempt.deleteMany(), t.prisma.publishedPost.deleteMany(), t.prisma.content.deleteMany(),
    t.prisma.mediaAsset.deleteMany(), t.prisma.facebookConnection.deleteMany(), t.prisma.activityLog.deleteMany(),
  ]);
  expect(await fb.finishLogin(t.prisma, "good-code", now)).toBeNull();
  expect(await fb.choosePage(t.prisma, "900", now)).toBeNull();
});
afterEach(() => void (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

async function add(change: object = {}) {
  return t.prisma.content.create({ data: { ...finished, options, approvedAt: now, ...change } });
}
const go = (c: { id: string; updatedAt: Date }, opts: Parameters<typeof publish>[2] = {}) =>
  publish(t.prisma, { id: c.id, version: c.updatedAt }, { now: at(0), timeout: 50, ...opts });
const status = async (id: string) => (await t.prisma.content.findUniqueOrThrow({ where: { id } })).status;

describe("the post text", () => {
  const base = { question: "Q?", options: [{ text: "a", isCorrect: true }, { text: "b", isCorrect: false }], caption: "Cap", hashtags: "#A" };
  it("includes the puzzle only when there is no image", () => {
    expect(postText({ ...base, image: null })).toBe("Q?\n\nA. a\nB. b\n\nCap\n\n#A");
    expect(postText({ ...base, image: { id: "i", url: "u", fileName: "f", width: 1, height: 1 } })).toBe("Cap\n\n#A");
    expect(postText({ ...base, options: [], hashtags: "", image: null })).toBe("Q?\n\nCap");
  });
  it("sends WebP as JPEG and keeps other formats", () => {
    expect(publishableImage("https://res.cloudinary.com/x/image/upload/v1/ahapuzzle/k.webp")).toBe("https://res.cloudinary.com/x/image/upload/v1/ahapuzzle/k.jpg");
    expect(publishableImage("https://res.cloudinary.com/x/image/upload/v1/ahapuzzle/k.png")).toMatch(/\.png$/);
  });
});

describe("publishing", () => {
  it("posts text to the feed and records it as published", async () => {
    const c = await add();
    expect(await go(c)).toEqual({ url: "https://www.facebook.com/900_1" });
    expect(meta.posts).toEqual([expect.objectContaining({ path: "900/feed", message: "What has keys?\n\nA. A piano\nB. A door\n\nCan you solve it?\n\n#AhaPuzzle" })]);
    expect(await status(c.id)).toBe("PUBLISHED");
    expect(await t.prisma.publishedPost.findMany()).toMatchObject([{ contentId: c.id, network: "FACEBOOK", externalId: "900_1", url: "https://www.facebook.com/900_1" }]);
    expect((await t.prisma.activityLog.findFirstOrThrow({ where: { contentId: c.id } })).action).toBe("Published on TheAhaSpot");
    expect(await getPublishing(t.prisma, c.id, now)).toMatchObject({ published: { url: "https://www.facebook.com/900_1" }, open: null, lastError: null });
  });

  it("posts an image by its link, with the caption", async () => {
    const image = await t.prisma.mediaAsset.create({
      data: { storageKey: "ahapuzzle/k", url: "https://res.cloudinary.com/x/image/upload/v1/ahapuzzle/k.webp", fileName: "k.webp", fileType: "image/webp", width: 1, height: 1, sizeBytes: 1 },
    });
    const c = await add({ media: { create: { mediaId: image.id } } });
    expect(await go(c)).toEqual({ url: "https://www.facebook.com/900_1" });
    expect(meta.posts[0]).toMatchObject({ path: "900/photos", url: "https://res.cloudinary.com/x/image/upload/v1/ahapuzzle/k.jpg", caption: "Can you solve it?\n\n#AhaPuzzle" });
    expect(meta.posts[0]).not.toHaveProperty("message");
  });

  it("proves the request comes from the server, and keeps the token out of the database record", async () => {
    await go(await add());
    const sent = meta.calls.at(-1)!;
    expect(sent.params.access_token).toBe(PAGE_TOKEN);
    expect(sent.params.appsecret_proof).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(await t.prisma.publishAttempt.findMany())).not.toMatch(new RegExp(`${PAGE_TOKEN}|${USER_TOKEN}|${SECRET}`));
  });

  it.each([
    ["a draft", { status: "DRAFT" }, "not-approved"],
    ["needing review", { status: "READY_FOR_REVIEW" }, "not-approved"],
    ["published", { status: "PUBLISHED" }, "not-approved"],
    ["a reel without its video", { format: "REEL" }, { missing: expect.arrayContaining(["a video"]) }],
    ["without a caption", { caption: "" }, { missing: ["a caption"] }],
  ])("refuses content that is %s", async (_name, change, refusal) => {
    expect(await go(await add(change))).toEqual(refusal);
    expect(meta.posts).toEqual([]);
    expect(await t.prisma.publishAttempt.count()).toBe(0);
  });

  it("refuses an older version, and without a working connection", async () => {
    const c = await add();
    expect(await publish(t.prisma, { id: c.id, version: new Date(0) }, { now: at(0) })).toBe("changed");
    await fb.markRefused(t.prisma);
    expect(await go(c)).toBe("not-connected");
    await t.prisma.facebookConnection.deleteMany();
    expect(await go(c)).toBe("not-connected");
    expect(await go({ id: "nope", updatedAt: now })).toBe("missing");
    expect(meta.posts).toEqual([]);
  });

  it("posts once when the button is pressed several times at once", async () => {
    const c = await add();
    const results = await Promise.all([1, 2, 3, 4].map(() => go(c)));
    expect(results.filter((r) => typeof r === "object")).toHaveLength(1);
    expect(results.filter((r) => r === "busy" || r === "not-approved")).toHaveLength(3);
    expect(meta.posts).toHaveLength(1);
    expect(await t.prisma.publishedPost.count()).toBe(1);
  });
});

describe("when Facebook refuses", () => {
  it("records the reason, keeps the approval, and allows another try", async () => {
    const c = await add();
    meta.postError = 368;
    expect(await go(c)).toEqual({ refused: 368 });
    expect(await status(c.id)).toBe("APPROVED");
    expect(await getPublishing(t.prisma, c.id, now)).toMatchObject({ open: null, lastError: { code: 368 } });
    meta.postError = 0;
    expect(await go(c)).toEqual({ url: "https://www.facebook.com/900_1" });
  });

  it("asks for a new connection when the token is refused", async () => {
    meta.postError = 190;
    expect(await go(await add())).toEqual({ refused: 190 });
    expect(await fb.getStatus(t.prisma, now)).toMatchObject({ state: "reconnect" });
  });
});

describe("when the answer is lost", () => {
  it.each([
    ["a timeout", { hang: true }],
    ["a network error", { down: true }],
    ["Meta's unknown error", { postError: 1 }],
    ["Meta being unavailable", { postError: 2 }],
  ])("after %s, it never retries and blocks changes until checked", async (_name, trouble) => {
    const c = await add();
    Object.assign(meta, trouble);
    expect(await go(c)).toBe("unclear");
    expect(await status(c.id)).toBe("APPROVED");
    const { open } = await getPublishing(t.prisma, c.id, now);
    expect(open).toMatchObject({ state: "unclear" });
    Object.assign(meta, { hang: false, down: false, postError: 0 });

    expect(await go(c)).toBe("busy");
    const content = ContentInput.parse({ ...finished, explanation: "", difficulty: "EASY", format: "POST", language: "EN", script: null, imageId: null, options: [{ text: "x", isCorrect: true }] });
    expect(await updateContent(t.prisma, { id: c.id, version: c.updatedAt, content })).toBe("publishing");
    expect(await takeStep(t.prisma, { id: c.id, version: c.updatedAt, to: "DRAFT" })).toBe("publishing");
    expect(await deleteContent(t.prisma, c.id)).toBe("publishing");
    expect(meta.posts).toEqual([]);
    expect(await t.prisma.content.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ title: "Riddle", status: "APPROVED" });
  });

  it("can be marked as not posted, which allows publishing again", async () => {
    const c = await add();
    meta.down = true;
    await go(c);
    const { open } = await getPublishing(t.prisma, c.id, now);
    expect(await settle(t.prisma, { attemptId: open!.id, link: null }, now)).toBeNull();
    expect(await settle(t.prisma, { attemptId: open!.id, link: null }, now)).toBe("missing");
    meta.down = false;
    expect(await go(c)).toEqual({ url: "https://www.facebook.com/900_1" });
  });

  it("can be marked as posted with the link from Facebook", async () => {
    const c = await add();
    meta.hang = true;
    await go(c);
    const { open } = await getPublishing(t.prisma, c.id, now);
    for (const link of ["https://evil.example/post", "javascript:alert(1)", "http://www.facebook.com/x", "https://www.facebook.com/"])
      expect(await settle(t.prisma, { attemptId: open!.id, link }, now)).toBe("bad-link");
    expect(await settle(t.prisma, { attemptId: open!.id, link: "https://www.facebook.com/TheAhaSpot/posts/123" }, now)).toBeNull();
    expect(await status(c.id)).toBe("PUBLISHED");
    expect(await t.prisma.publishedPost.findFirst()).toMatchObject({ url: "https://www.facebook.com/TheAhaSpot/posts/123", externalId: null });
  });

  it("waits a minute before a running attempt counts as unclear", async () => {
    const c = await add();
    const attempt = await t.prisma.publishAttempt.create({ data: { contentId: c.id, network: "FACEBOOK", pageId: "900", message: "m", startedAt: now } });
    expect((await getPublishing(t.prisma, c.id, now)).open).toMatchObject({ state: "running" });
    expect(await settle(t.prisma, { attemptId: attempt.id, link: null }, now)).toBe("running");
    const later = new Date(now.getTime() + STALE_AFTER);
    expect((await getPublishing(t.prisma, c.id, later)).open).toMatchObject({ state: "unclear" });
    expect(await settle(t.prisma, { attemptId: attempt.id, link: null }, later)).toBeNull();
  });

  it("allows only one open attempt per item in the database itself", async () => {
    const c = await add();
    const open = { contentId: c.id, network: "FACEBOOK", pageId: "900", message: "m" };
    await t.prisma.publishAttempt.create({ data: { ...open, state: "UNKNOWN" } });
    await expect(t.prisma.publishAttempt.create({ data: open })).rejects.toThrow();
    await t.prisma.publishAttempt.create({ data: { ...open, state: "FAILED" } });
  });
});
