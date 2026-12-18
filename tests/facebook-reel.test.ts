import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteContent, takeStep } from "@/server/content/service";
import * as fb from "@/server/facebook/connection";
import { getPublishing, publish, STALE_AFTER } from "@/server/facebook/publish";
import { advanceReel, stopReel } from "@/server/facebook/reel";
import { removeFromFacebook } from "@/server/facebook/remove";
import { cancelSchedule, checkSchedules, moveSchedule } from "@/server/facebook/schedule";
import { fakeMeta, SETTINGS } from "./fake-meta";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
let meta: ReturnType<typeof fakeMeta>;
const now = new Date("2026-12-18T09:00:00Z");
const HOUR = 3_600_000;
const VIDEO_URL = "https://res.cloudinary.com/x/video/upload/v1/ahapuzzle/clip.mp4";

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

async function addReel() {
  const video = await t.prisma.mediaAsset.create({
    data: { storageKey: `k${Math.random()}`, url: VIDEO_URL, fileName: "clip.mp4", fileType: "video/mp4", kind: "VIDEO", width: 720, height: 1280, durationMs: 8000, sizeBytes: 1_300_000 },
  });
  return t.prisma.content.create({
    data: {
      title: "Reel riddle", category: "LOGIC", type: "RIDDLE", format: "REEL", question: "What has keys?", answer: "A piano",
      caption: "Can you solve it?", hashtags: "#AhaPuzzle", status: "APPROVED", approvedAt: now,
      script: { create: { hook: "Wait for it", scenes: { create: [{ position: 0, narration: "Look closely" }] } } },
      media: { create: { mediaId: video.id, role: "VIDEO" } },
    },
  });
}
const at = (ms: number) => () => new Date(now.getTime() + ms);
const send = (c: { id: string; updatedAt: Date }, when?: Date) =>
  publish(t.prisma, { id: c.id, version: c.updatedAt, at: when }, { now: at(0), timeout: 50, timeZone: "Europe/Oslo" });
const advance = (attemptId: string, ms = 5_000) => advanceReel(t.prisma, attemptId, { now: at(ms), timeout: 50, timeZone: "Europe/Oslo" });
const load = (id: string) => t.prisma.content.findUniqueOrThrow({ where: { id } });
const attempt = () => t.prisma.publishAttempt.findFirstOrThrow({ orderBy: { startedAt: "desc" } });
const lastAction = async (contentId: string) =>
  (await t.prisma.activityLog.findFirstOrThrow({ where: { contentId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })).action;
const finishes = () => meta.calls.filter((c) => c.path === "900/video_reels" && c.params.upload_phase === "finish");
async function started(when?: Date) {
  const c = await addReel();
  const result = await send(c, when);
  expect(result).toEqual({ started: expect.any(String) });
  return { c, attemptId: (result as { started: string }).started };
}

describe("publishing a Reel now", () => {
  it("sends the video link, then publishes once Facebook has it", async () => {
    const { c, attemptId } = await started();
    expect(meta.reels[0]).toMatchObject({ id: "reel1", fileUrl: VIDEO_URL, uploaded: true });
    expect(await attempt()).toMatchObject({ state: "PENDING", reelStep: "UPLOADING", externalId: "reel1", videoUrl: VIDEO_URL });
    expect((await load(c.id)).status).toBe("APPROVED");
    // A Reel on its way is never "unclear", however long it takes.
    expect((await getPublishing(t.prisma, c.id, new Date(now.getTime() + STALE_AFTER * 5))).open).toMatchObject({ state: "running", reel: "UPLOADING" });

    expect(await advance(attemptId)).toBe("processing");
    expect(finishes()[0].params).toMatchObject({ video_id: "reel1", video_state: "PUBLISHED", description: "Can you solve it?\n\n#AhaPuzzle" });
    expect(await advance(attemptId)).toBe("published");
    expect((await load(c.id)).status).toBe("PUBLISHED");
    expect(await t.prisma.publishedPost.findFirstOrThrow()).toMatchObject({ externalId: "reel1", url: "https://www.facebook.com/reel/reel1" });
    expect(await lastAction(c.id)).toBe("Published on TheAhaSpot");
    expect(await advance(attemptId)).toBe("missing");
  });

  it("waits while Facebook fetches and processes, and sends finish once", async () => {
    meta.reelSlow = true;
    meta.uploadHang = true;
    const { c, attemptId } = await started();
    expect(await advance(attemptId)).toBe("uploading");
    expect(finishes()).toHaveLength(0);
    meta.reels[0].uploaded = true;
    expect(await advance(attemptId)).toBe("processing");
    expect(await advance(attemptId)).toBe("processing");
    expect(finishes()).toHaveLength(1);
    meta.reels[0].processed = true;
    expect(await advance(attemptId)).toBe("published");
    expect((await load(c.id)).status).toBe("PUBLISHED");
  });

  it("sends finish again when Facebook didn't answer it, or lost it", async () => {
    meta.reelSlow = true;
    const { attemptId } = await started();
    meta.reels[0].uploaded = true;
    meta.finishError = 1;
    expect(await advance(attemptId)).toBe("uploading");
    expect((await attempt()).reelStep).toBe("UPLOADING");
    meta.finishError = 0;
    expect(await advance(attemptId)).toBe("processing");
    // Processed, but Facebook has no finish on record.
    delete meta.reels[0].finish;
    meta.reels[0].processed = true;
    expect(await advance(attemptId)).toBe("processing");
    expect(finishes()).toHaveLength(3);
    expect(await advance(attemptId)).toBe("published");
  });

  it("records it once when two checks run together", async () => {
    const { attemptId } = await started();
    await advance(attemptId);
    await Promise.all([advance(attemptId), advance(attemptId)]);
    expect(await t.prisma.publishedPost.count()).toBe(1);
  });

  it("can be removed from Facebook like any post", async () => {
    const { c, attemptId } = await started();
    await advance(attemptId);
    await advance(attemptId);
    expect(await removeFromFacebook(t.prisma, c.id, { now: at(60_000), timeout: 50 })).toBeNull();
    expect(meta.reels[0].deleted).toBe(true);
    expect((await load(c.id)).status).toBe("APPROVED");
  });
});

describe("while a Reel is on its way", () => {
  it("locks the item", async () => {
    const { c } = await started();
    expect(await send(c)).toBe("busy");
    expect(await takeStep(t.prisma, { id: c.id, version: c.updatedAt, to: "DRAFT" })).not.toBeNull();
    expect(await deleteContent(t.prisma, c.id)).toBe("publishing");
  });

  it("can be stopped, which deletes it on Facebook", async () => {
    const { c, attemptId } = await started();
    expect(await stopReel(t.prisma, attemptId, { now: at(5_000), timeout: 50 })).toBeNull();
    expect(meta.reels[0].deleted).toBe(true);
    expect((await attempt()).state).toBe("FAILED");
    expect(await lastAction(c.id)).toBe("Reel stopped");
    expect((await getPublishing(t.prisma, c.id, now)).open).toBeNull();
    expect(await send(await load(c.id))).toEqual({ started: expect.any(String) });
  });

  it("isn't stopped when Facebook refuses to delete it", async () => {
    const { attemptId } = await started();
    meta.deleteError = 200;
    expect(await stopReel(t.prisma, attemptId, { now: at(5_000), timeout: 50 })).toEqual({ refused: 200 });
    expect((await attempt()).state).toBe("PENDING");
  });
});

describe("when a Reel fails", () => {
  it("sends nothing when Facebook refuses or doesn't answer the start", async () => {
    const c = await addReel();
    meta.postError = 200;
    expect(await send(c)).toEqual({ refused: 200 });
    meta.postError = 1;
    expect(await send(c)).toBe("not-sent");
    expect(await t.prisma.publishAttempt.count({ where: { state: "FAILED" } })).toBe(2);
    meta.postError = 0;
    expect(await send(c)).toEqual({ started: expect.any(String) });
  });

  it("deletes the video when Facebook refuses the file", async () => {
    const c = await addReel();
    meta.uploadError = 100;
    expect(await send(c)).toEqual({ refused: 100 });
    expect(meta.reels[0].deleted).toBe(true);
    expect((await attempt()).state).toBe("FAILED");
  });

  it("deletes the video when Facebook refuses to publish it", async () => {
    const { c, attemptId } = await started();
    meta.finishError = 368;
    expect(await advance(attemptId)).toEqual({ refused: 368 });
    expect(meta.reels[0].deleted).toBe(true);
    expect(await lastAction(c.id)).toBe("Reel not published: Facebook refused it (error 368)");
    expect((await load(c.id)).status).toBe("APPROVED");
  });

  it("fails when Facebook can't process it", async () => {
    const { c, attemptId } = await started();
    meta.reelFailed = true;
    expect(await advance(attemptId)).toBe("failed");
    expect(await lastAction(c.id)).toBe("Reel not published: Facebook couldn't process the video");
    expect(meta.reels[0].deleted).toBe(true);
  });

  it("fails when the file never arrives", async () => {
    meta.reelSlow = true;
    const { attemptId } = await started();
    expect(await advance(attemptId, 9 * 60_000)).toBe("uploading");
    expect(await advance(attemptId, 11 * 60_000)).toBe("failed");
  });

  it("fails when the video was deleted on Facebook", async () => {
    const { attemptId } = await started();
    meta.reels[0].deleted = true;
    expect(await advance(attemptId)).toBe("failed");
  });

  it("changes nothing when Facebook doesn't answer a check", async () => {
    const { attemptId } = await started();
    meta.hang = true;
    expect(await advance(attemptId)).toBe("unclear");
    expect((await attempt()).state).toBe("PENDING");
  });
});

describe("scheduling a Reel", () => {
  const when = new Date(now.getTime() + 24 * HOUR);

  async function scheduled() {
    const { c, attemptId } = await started(when);
    expect(await advance(attemptId)).toBe("processing");
    expect(finishes()[0].params).toMatchObject({ video_state: "SCHEDULED", scheduled_publish_time: String(when.getTime() / 1000) });
    expect(await advance(attemptId)).toBe("scheduled");
    return c;
  }

  it("records it as scheduled at Facebook's time", async () => {
    const c = await scheduled();
    expect((await load(c.id)).status).toBe("SCHEDULED");
    expect(await t.prisma.scheduledPost.findFirstOrThrow()).toMatchObject({ state: "ACTIVE", externalId: "reel1", scheduledAt: when });
  });

  it("refuses a time too soon before sending anything", async () => {
    const c = await addReel();
    expect(await send(c, new Date(now.getTime() + 60_000))).toEqual({ badTime: expect.any(String) });
    expect(meta.reels).toHaveLength(0);
  });

  it("moves and cancels it on Facebook", async () => {
    const c = await scheduled();
    const later = new Date(when.getTime() + HOUR);
    expect(await moveSchedule(t.prisma, { contentId: c.id, at: later }, { now: at(60_000), timeout: 50 })).toBeNull();
    expect(meta.reels[0].finish?.scheduled_publish_time).toBe(String(later.getTime() / 1000));
    expect(await cancelSchedule(t.prisma, c.id, { now: at(60_000), timeout: 50 })).toBeNull();
    expect(meta.reels[0].deleted).toBe(true);
    expect((await load(c.id)).status).toBe("APPROVED");
  });

  it("shows as published once Facebook has published it", async () => {
    const c = await scheduled();
    const after = { now: () => new Date(when.getTime() + 60_000), timeout: 50 };
    expect(await checkSchedules(t.prisma, after)).toEqual({ published: 0, gone: 0, waiting: 1 });
    meta.live.push("reel1");
    expect(await checkSchedules(t.prisma, after)).toEqual({ published: 1, gone: 0, waiting: 0 });
    expect((await load(c.id)).status).toBe("PUBLISHED");
    expect((await t.prisma.publishedPost.findFirstOrThrow()).url).toBe("https://www.facebook.com/reel/reel1");
  });

  it("goes back to Approved when deleted on Facebook", async () => {
    const c = await scheduled();
    meta.reels[0].deleted = true;
    expect(await checkSchedules(t.prisma, { now: () => new Date(when.getTime() + 60_000), timeout: 50 })).toEqual({ published: 0, gone: 1, waiting: 0 });
    expect((await load(c.id)).status).toBe("APPROVED");
  });
});
