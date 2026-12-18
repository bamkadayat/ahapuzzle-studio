import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteContent } from "@/server/content/service";
import { listPublished } from "@/server/content/queries";
import * as fb from "@/server/facebook/connection";
import { getPublishing, publish, settle } from "@/server/facebook/publish";
import { deleteEverywhere, removeFromFacebook } from "@/server/facebook/remove";
import { fakeMeta, SETTINGS } from "./fake-meta";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
let meta: ReturnType<typeof fakeMeta>;
const now = new Date("2026-12-18T09:00:00Z");
const clock = () => now;
const finished = {
  title: "Riddle", category: "LOGIC", type: "MULTIPLE_CHOICE", question: "What has keys?", answer: "A piano",
  caption: "Can you solve it?", hashtags: "#AhaPuzzle", status: "APPROVED", approvedAt: now,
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
    t.prisma.facebookConnection.deleteMany(), t.prisma.activityLog.deleteMany(),
  ]);
  expect(await fb.finishLogin(t.prisma, "good-code", now)).toBeNull();
  expect(await fb.choosePage(t.prisma, "900", now)).toBeNull();
});
afterEach(() => void (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

async function published() {
  const c = await t.prisma.content.create({ data: { ...finished, options } });
  expect(await publish(t.prisma, { id: c.id, version: c.updatedAt }, { now: clock, timeout: 50 })).toHaveProperty("url");
  return c.id;
}
const remove = (id: string) => removeFromFacebook(t.prisma, id, { now: clock, timeout: 50 });
const content = (id: string) => t.prisma.content.findUniqueOrThrow({ where: { id } });
const deletes = () => meta.calls.filter((c) => c.method === "DELETE" && c.path.startsWith("900_"));

describe("removing a post from Facebook", () => {
  it("deletes the post, keeps the item as Approved, and marks the record removed", async () => {
    const id = await published();
    expect(await remove(id)).toBeNull();
    expect(meta.deleted).toEqual(["900_1"]);
    expect((await content(id)).status).toBe("APPROVED");
    expect(await t.prisma.publishedPost.findFirstOrThrow()).toMatchObject({ externalId: "900_1", removedAt: now });
    expect((await t.prisma.activityLog.findFirstOrThrow({ where: { contentId: id }, orderBy: { createdAt: "desc" } })).action).toBe("Removed from Facebook");
    expect((await getPublishing(t.prisma, id, now)).published).toBeNull();
    expect(await listPublished(t.prisma)).toEqual([]);
  });

  it("can publish the same item again afterwards", async () => {
    const id = await published();
    expect(await remove(id)).toBeNull();
    const c = await content(id);
    expect(await publish(t.prisma, { id, version: c.updatedAt }, { now: clock, timeout: 50 })).toHaveProperty("url");
    expect((await content(id)).status).toBe("PUBLISHED");
    expect((await getPublishing(t.prisma, id, now)).published?.url).toBe("https://www.facebook.com/900_2");
    expect(await t.prisma.publishedPost.count()).toBe(2);
  });

  it("records a post that was already deleted on Facebook", async () => {
    const id = await published();
    meta.deleted.push("900_1");
    expect(await remove(id)).toBeNull();
    expect((await content(id)).status).toBe("APPROVED");
    expect((await t.prisma.activityLog.findFirstOrThrow({ where: { contentId: id }, orderBy: { createdAt: "desc" } })).action).toBe("Recorded as removed from Facebook");
  });

  it("records a post that was settled by hand without asking Facebook", async () => {
    const c = await t.prisma.content.create({ data: { ...finished, options } });
    meta.hang = true;
    expect(await publish(t.prisma, { id: c.id, version: c.updatedAt }, { now: clock, timeout: 50 })).toBe("unclear");
    const open = (await getPublishing(t.prisma, c.id, new Date(now.getTime() + 61_000))).open!;
    expect(await settle(t.prisma, { attemptId: open.id, link: "https://www.facebook.com/AhaPuzzle/posts/1" }, new Date(now.getTime() + 61_000))).toBeNull();
    meta.hang = false;
    expect(await remove(c.id)).toBeNull();
    expect(deletes()).toEqual([]);
    expect((await content(c.id)).status).toBe("APPROVED");
  });

  it("keeps everything when Facebook refuses", async () => {
    const id = await published();
    meta.deleteError = 200;
    expect(await remove(id)).toEqual({ refused: 200 });
    expect((await content(id)).status).toBe("PUBLISHED");
    expect(await t.prisma.publishedPost.findFirstOrThrow()).toMatchObject({ removedAt: null });
  });

  it("asks for a reconnect when the token is refused", async () => {
    const id = await published();
    meta.deleteError = 190;
    expect(await remove(id)).toEqual({ refused: 190 });
    expect((await t.prisma.facebookConnection.findFirstOrThrow()).needsReconnect).toBe(true);
    expect(await remove(id)).toBe("not-connected");
  });

  it("changes nothing when Facebook doesn't answer, and a second try works", async () => {
    const id = await published();
    meta.hang = true;
    expect(await remove(id)).toBe("unclear");
    expect((await content(id)).status).toBe("PUBLISHED");
    meta.hang = false;
    expect(await remove(id)).toBeNull();
    expect((await content(id)).status).toBe("APPROVED");
  });

  it("treats an unclear Meta error as unclear", async () => {
    const id = await published();
    for (const code of [1, 2]) {
      meta.deleteError = code;
      expect(await remove(id)).toBe("unclear");
    }
    expect((await content(id)).status).toBe("PUBLISHED");
  });

  it("removes once when clicked twice at the same time", async () => {
    const id = await published();
    const results = await Promise.all([remove(id), remove(id)]);
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect(results).toContain("not-published");
    expect(await t.prisma.activityLog.count({ where: { contentId: id, action: { contains: "emoved" } } })).toBe(1);
  });

  it("refuses items that aren't published", async () => {
    const c = await t.prisma.content.create({ data: { ...finished, options } });
    expect(await remove(c.id)).toBe("not-published");
    expect(await remove("nope")).toBe("missing");
    expect(deletes()).toEqual([]);
  });

  it("can delete the item in Studio once it is off Facebook, with its post records", async () => {
    const id = await published();
    expect(await remove(id)).toBeNull();
    expect(await deleteContent(t.prisma, id)).toBeNull();
    expect(await t.prisma.content.count()).toBe(0);
    expect(await t.prisma.publishedPost.count()).toBe(0);
    expect((await t.prisma.activityLog.findFirstOrThrow({ orderBy: { createdAt: "desc" } })).action).toBe("Deleted");
  });

  it("never deletes an item whose post is still on Facebook", async () => {
    const id = await published();
    // Even if its status were changed behind the app's back, the live post keeps it.
    await t.prisma.content.update({ where: { id }, data: { status: "APPROVED" } });
    expect(await deleteContent(t.prisma, id)).toBe("still-live");
    expect(await t.prisma.content.count()).toBe(1);
    expect(await t.prisma.publishedPost.count()).toBe(1);
  });
});

describe("deleting everywhere", () => {
  const everywhere = (id: string) => deleteEverywhere(t.prisma, id, { now: clock, timeout: 50 });

  it("deletes the post on Facebook, then the item in Studio", async () => {
    const id = await published();
    expect(await everywhere(id)).toBeNull();
    expect(meta.deleted).toEqual(["900_1"]);
    expect(await t.prisma.content.count()).toBe(0);
    expect(await t.prisma.publishedPost.count()).toBe(0);
    expect(await t.prisma.publishAttempt.count()).toBe(0);
    const log = await t.prisma.activityLog.findMany({ orderBy: { createdAt: "asc" }, select: { action: true, contentTitle: true } });
    expect(log.slice(-2)).toEqual([{ action: "Removed from Facebook", contentTitle: "Riddle" }, { action: "Deleted", contentTitle: "Riddle" }]);
  });

  it("deletes nothing when Facebook refuses or doesn't answer", async () => {
    const id = await published();
    meta.deleteError = 200;
    expect(await everywhere(id)).toEqual({ refused: 200 });
    meta.deleteError = 0;
    meta.hang = true;
    expect(await everywhere(id)).toBe("unclear");
    expect((await content(id)).status).toBe("PUBLISHED");
    expect(await t.prisma.publishedPost.findFirstOrThrow()).toMatchObject({ removedAt: null });
  });

  it("also works when the post was already deleted on Facebook", async () => {
    const id = await published();
    meta.deleted.push("900_1");
    expect(await everywhere(id)).toBeNull();
    expect(await t.prisma.content.count()).toBe(0);
  });

  it("refuses items that aren't published", async () => {
    const c = await t.prisma.content.create({ data: { ...finished, options } });
    expect(await everywhere(c.id)).toBe("not-published");
    expect(await t.prisma.content.count()).toBe(1);
  });

  it("deletes once when clicked twice at the same time", async () => {
    const id = await published();
    const results = await Promise.all([everywhere(id), everywhere(id)]);
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect(await t.prisma.activityLog.count({ where: { action: "Deleted" } })).toBe(1);
  });
});
