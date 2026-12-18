import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { localInput, zonedMoment } from "@/lib/dates";
import { scheduleProblem } from "@/lib/schedule";
import { listEvents } from "@/server/content/queries";
import { deleteContent, takeStep } from "@/server/content/service";
import * as fb from "@/server/facebook/connection";
import { findLostSchedule, getPublishing, publish, STALE_AFTER } from "@/server/facebook/publish";
import { removeFromFacebook } from "@/server/facebook/remove";
import { cancelSchedule, checkSchedules, moveSchedule } from "@/server/facebook/schedule";
import { fakeMeta, SETTINGS } from "./fake-meta";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
let meta: ReturnType<typeof fakeMeta>;
const now = new Date("2026-12-18T09:00:00Z");
const clock = (ms = 0) => () => new Date(now.getTime() + ms);
const HOUR = 3_600_000;
const at = new Date(now.getTime() + 24 * HOUR);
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
    t.prisma.publishAttempt.deleteMany(), t.prisma.publishedPost.deleteMany(), t.prisma.scheduledPost.deleteMany(),
    t.prisma.content.deleteMany(), t.prisma.mediaAsset.deleteMany(), t.prisma.facebookConnection.deleteMany(), t.prisma.activityLog.deleteMany(),
  ]);
  expect(await fb.finishLogin(t.prisma, "good-code", now)).toBeNull();
  expect(await fb.choosePage(t.prisma, "900", now)).toBeNull();
});
afterEach(() => void (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

const add = (change: object = {}) => t.prisma.content.create({ data: { ...finished, options, ...change } });
const schedule = (c: { id: string; updatedAt: Date }, when = at, ms = 0) =>
  publish(t.prisma, { id: c.id, version: c.updatedAt, at: when }, { now: clock(ms), timeout: 50, timeZone: "Europe/Oslo" });
const load = (id: string) => t.prisma.content.findUniqueOrThrow({ where: { id } });
const lastAction = async (contentId: string) =>
  (await t.prisma.activityLog.findFirstOrThrow({ where: { contentId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })).action;
const facebookCalls = () => meta.calls.filter((c) => c.path.startsWith("900"));

describe("times", () => {
  it("reads the date-time field in Oslo time, summer and winter", () => {
    expect(zonedMoment("2026-12-20T18:00", "Europe/Oslo")?.toISOString()).toBe("2026-12-20T17:00:00.000Z");
    expect(zonedMoment("2027-06-01T18:00", "Europe/Oslo")?.toISOString()).toBe("2027-06-01T16:00:00.000Z");
    expect(localInput(new Date("2026-12-20T17:00:00Z"), "Europe/Oslo")).toBe("2026-12-20T18:00");
  });
  it("refuses text that isn't a time, and a time the clocks skip", () => {
    for (const bad of ["", "tomorrow", "2026-02-30T10:00", "2026-12-20 18:00", "2027-03-28T02:30"]) expect(zonedMoment(bad, "Europe/Oslo")).toBeNull();
  });
  it("allows 15 minutes to 29 days ahead", () => {
    const m = (min: number) => new Date(now.getTime() + min * 60_000);
    expect(scheduleProblem(m(14), now)).toMatch(/15 minutes/);
    expect(scheduleProblem(m(15), now)).toBeNull();
    expect(scheduleProblem(m(29 * 24 * 60), now)).toBeNull();
    expect(scheduleProblem(m(29 * 24 * 60 + 1), now)).toMatch(/29 days/);
  });
});

describe("scheduling", () => {
  it("asks Facebook to publish a text post later, and records it as scheduled", async () => {
    const c = await add();
    expect(await schedule(c)).toEqual({ scheduledFor: at });
    expect(meta.posts[0]).toMatchObject({ path: "900/feed", published: "false", scheduled_publish_time: String(at.getTime() / 1000) });
    expect((await load(c.id)).status).toBe("SCHEDULED");
    expect(await t.prisma.scheduledPost.findFirstOrThrow()).toMatchObject({ state: "ACTIVE", method: "FACEBOOK", externalId: "900_1", scheduledAt: at, timeZone: "Europe/Oslo" });
    expect(await lastAction(c.id)).toBe("Scheduled on TheAhaSpot for Dec 19, 2026, 10:00 AM");
    expect((await getPublishing(t.prisma, c.id, now)).scheduled).toEqual({ at, timeZone: "Europe/Oslo" });
    expect((await listEvents(t.prisma, { from: now, to: new Date(now.getTime() + 48 * HOUR) })).map((e) => e.kind)).toEqual(["scheduled"]);
  });

  it("builds the post ID of a scheduled photo, which Facebook doesn't return", async () => {
    const image = await t.prisma.mediaAsset.create({
      data: { storageKey: "k", url: "https://res.cloudinary.com/x/image/upload/v1/a.png", fileName: "a.png", fileType: "image/png", width: 1, height: 1, sizeBytes: 1 },
    });
    const c = await add({ media: { create: { mediaId: image.id, role: "PUZZLE" } } });
    expect(await schedule(c)).toEqual({ scheduledFor: at });
    expect(meta.posts[0]).toMatchObject({ path: "900/photos", published: "false" });
    expect((await t.prisma.scheduledPost.findFirstOrThrow()).externalId).toBe("900_1");
  });

  it("refuses bad times and unready items without calling Facebook", async () => {
    const c = await add();
    expect(await schedule(c, new Date(now.getTime() + 5 * 60_000))).toEqual({ badTime: expect.stringMatching(/15 minutes/) });
    expect(await schedule(c, new Date(now.getTime() + 40 * 24 * HOUR))).toEqual({ badTime: expect.stringMatching(/29 days/) });
    const draft = await add({ status: "DRAFT" });
    expect(await schedule(draft)).toBe("not-approved");
    const reel = await add({ format: "REEL" });
    expect(await schedule(reel)).toEqual({ missing: expect.arrayContaining(["a video"]) });
    await t.prisma.facebookConnection.updateMany({ data: { needsReconnect: true } });
    expect(await schedule(c)).toBe("not-connected");
    expect(facebookCalls().filter((x) => x.method === "POST")).toEqual([]);
  });

  it("schedules once when clicked twice", async () => {
    const c = await add();
    const results = await Promise.all([schedule(c), schedule(c)]);
    expect(results).toContainEqual({ scheduledFor: at });
    expect(results).toContain("busy");
    expect(meta.posts).toHaveLength(1);
    expect(await t.prisma.scheduledPost.count()).toBe(1);
  });

  it("can't be edited, approved again or deleted while scheduled", async () => {
    const c = await add();
    await schedule(c);
    const s = await load(c.id);
    expect(await takeStep(t.prisma, { id: c.id, version: s.updatedAt, to: "DRAFT" })).toBe("not-allowed");
    expect(await deleteContent(t.prisma, c.id)).toBe("locked");
  });
});

describe("an unclear answer while scheduling", () => {
  async function lost() {
    const c = await add();
    meta.hang = true;
    expect(await schedule(c)).toBe("unclear");
    meta.hang = false;
    const open = (await getPublishing(t.prisma, c.id, new Date(now.getTime() + STALE_AFTER + 1))).open!;
    expect(open).toMatchObject({ state: "unclear", scheduledFor: at });
    return { c, attemptId: open.id };
  }
  const later = { now: new Date(now.getTime() + 2 * 60_000), timeout: 50, timeZone: "Europe/Oslo" };

  it("finds it among the Page's scheduled posts when Facebook did schedule it", async () => {
    const { c, attemptId } = await lost();
    // Facebook did get it: the answer was lost on the way back.
    meta.posts.push({ path: "900/feed", message: "What has keys?\n\nA. A piano\nB. A door\n\nCan you solve it?\n\n#AhaPuzzle", published: "false", scheduled_publish_time: String(at.getTime() / 1000) });
    expect(await findLostSchedule(t.prisma, attemptId, later)).toBe("scheduled");
    expect((await load(c.id)).status).toBe("SCHEDULED");
    expect((await t.prisma.scheduledPost.findFirstOrThrow()).externalId).toBe("900_1");
  });

  it("records it as not scheduled when it isn't there, and allows a new try", async () => {
    const { c, attemptId } = await lost();
    expect(await findLostSchedule(t.prisma, attemptId, later)).toBe("not-scheduled");
    const fresh = await load(c.id);
    expect(fresh.status).toBe("APPROVED");
    expect(await schedule(fresh)).toEqual({ scheduledFor: at });
  });

  it("refuses close to the time, when the post may already be leaving the list", async () => {
    const { attemptId } = await lost();
    expect(await findLostSchedule(t.prisma, attemptId, { ...later, now: new Date(at.getTime() - 60_000) })).toBe("too-late");
    expect(facebookCalls().filter((x) => x.path === "900/scheduled_posts")).toEqual([]);
  });

  it("waits while a sent request may still get its answer", async () => {
    const c = await add();
    const { id } = await t.prisma.publishAttempt.create({
      data: { contentId: c.id, network: "FACEBOOK", pageId: "900", message: "x", state: "PENDING", startedAt: now, scheduledFor: at },
    });
    expect(await findLostSchedule(t.prisma, id, { ...later, now: new Date(now.getTime() + 1000) })).toBe("running");
  });
});

describe("changing and cancelling", () => {
  async function scheduled() {
    const c = await add();
    await schedule(c);
    return c.id;
  }
  const opts = (ms = 0) => ({ now: clock(ms), timeout: 50 });

  it("moves it on Facebook and here", async () => {
    const id = await scheduled();
    const to = new Date(at.getTime() + 2 * HOUR);
    expect(await moveSchedule(t.prisma, { contentId: id, at: to }, opts())).toBeNull();
    expect(meta.posts[0].scheduled_publish_time).toBe(String(to.getTime() / 1000));
    expect((await t.prisma.scheduledPost.findFirstOrThrow()).scheduledAt).toEqual(to);
    expect(await lastAction(id)).toMatch(/^Moved to Dec 19, 2026, 12:00 PM$/);
  });

  it("keeps the old time when the new one is bad, Facebook refuses, or doesn't answer", async () => {
    const id = await scheduled();
    expect(await moveSchedule(t.prisma, { contentId: id, at: new Date(now.getTime() + 60_000) }, opts())).toEqual({ badTime: expect.any(String) });
    meta.readError = 200;
    expect(await moveSchedule(t.prisma, { contentId: id, at: new Date(at.getTime() + HOUR) }, opts())).toEqual({ refused: 200 });
    meta.readError = 0;
    meta.hang = true;
    expect(await moveSchedule(t.prisma, { contentId: id, at: new Date(at.getTime() + HOUR) }, opts())).toBe("unclear");
    expect((await t.prisma.scheduledPost.findFirstOrThrow()).scheduledAt).toEqual(at);
  });

  it("cancels on Facebook and goes back to Approved", async () => {
    const id = await scheduled();
    expect(await cancelSchedule(t.prisma, id, opts())).toBeNull();
    expect(meta.deleted).toEqual(["900_1"]);
    expect((await load(id)).status).toBe("APPROVED");
    expect((await t.prisma.scheduledPost.findFirstOrThrow()).state).toBe("CANCELLED");
    expect(await lastAction(id)).toBe("Schedule cancelled");
    expect((await getPublishing(t.prisma, id, now)).scheduled).toBeNull();
  });

  it("cancels here when it was already deleted on Facebook", async () => {
    const id = await scheduled();
    meta.deleted.push("900_1");
    expect(await cancelSchedule(t.prisma, id, opts())).toBeNull();
    expect((await load(id)).status).toBe("APPROVED");
  });

  it("changes nothing when Facebook refuses or doesn't answer", async () => {
    const id = await scheduled();
    meta.deleteError = 200;
    expect(await cancelSchedule(t.prisma, id, opts())).toEqual({ refused: 200 });
    meta.deleteError = 0;
    meta.hang = true;
    expect(await cancelSchedule(t.prisma, id, opts())).toBe("unclear");
    expect((await load(id)).status).toBe("SCHEDULED");
  });

  it("refuses in the last minute, when Facebook may be publishing it", async () => {
    const id = await scheduled();
    const almost = at.getTime() - now.getTime() - 30_000;
    expect(await cancelSchedule(t.prisma, id, opts(almost))).toBe("too-late");
    expect(await moveSchedule(t.prisma, { contentId: id, at: new Date(at.getTime() + HOUR) }, opts(almost))).toBe("too-late");
  });
});

describe("checking what Facebook published", () => {
  async function scheduled() {
    const c = await add();
    await schedule(c);
    return c.id;
  }
  const after = (ms: number) => ({ now: () => new Date(at.getTime() + ms), timeout: 50 });

  it("doesn't ask before the time", async () => {
    await scheduled();
    const before = meta.calls.length;
    expect(await checkSchedules(t.prisma, { now: clock(), timeout: 50 })).toEqual({ published: 0, gone: 0, waiting: 0 });
    expect(meta.calls.length).toBe(before);
  });

  it("records a published one, with its link, at its time", async () => {
    const id = await scheduled();
    meta.live.push("900_1");
    expect(await checkSchedules(t.prisma, after(60_000))).toEqual({ published: 1, gone: 0, waiting: 0 });
    expect((await load(id)).status).toBe("PUBLISHED");
    expect(await t.prisma.publishedPost.findFirstOrThrow()).toMatchObject({ externalId: "900_1", url: "https://www.facebook.com/900_1", publishedAt: at });
    expect((await t.prisma.scheduledPost.findFirstOrThrow()).state).toBe("COMPLETED");
    expect(await lastAction(id)).toBe("Published on TheAhaSpot as scheduled");
    // And it can be removed like any published post.
    expect(await removeFromFacebook(t.prisma, id, after(120_000))).toBeNull();
  });

  it("waits for one that isn't out yet, and follows a time moved on Facebook", async () => {
    await scheduled();
    const moved = new Date(at.getTime() + HOUR);
    meta.posts[0].scheduled_publish_time = String(moved.getTime() / 1000);
    expect(await checkSchedules(t.prisma, after(60_000))).toEqual({ published: 0, gone: 0, waiting: 1 });
    expect((await t.prisma.scheduledPost.findFirstOrThrow()).scheduledAt).toEqual(moved);
  });

  it("notices one deleted on Facebook", async () => {
    const id = await scheduled();
    meta.deleted.push("900_1");
    expect(await checkSchedules(t.prisma, after(60_000))).toEqual({ published: 0, gone: 1, waiting: 0 });
    expect((await load(id)).status).toBe("APPROVED");
    expect(await lastAction(id)).toBe("The scheduled post was deleted on Facebook");
  });

  it("changes nothing when Facebook doesn't answer", async () => {
    const id = await scheduled();
    meta.hang = true;
    expect(await checkSchedules(t.prisma, after(60_000))).toEqual({ published: 0, gone: 0, waiting: 0 });
    expect((await load(id)).status).toBe("SCHEDULED");
  });

  it("records it once when two checks run together", async () => {
    await scheduled();
    meta.live.push("900_1");
    await Promise.all([checkSchedules(t.prisma, after(60_000)), checkSchedules(t.prisma, after(60_000))]);
    expect(await t.prisma.publishedPost.count()).toBe(1);
    expect(await t.prisma.activityLog.count({ where: { action: { startsWith: "Published" } } })).toBe(1);
  });
});
