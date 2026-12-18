import { DEFAULT_TIME_ZONE } from "@/lib/defaults";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { OPEN_ATTEMPT } from "@/server/content/service";
import { markRefused, pageAccess } from "./connection";
import { deletePost, finishReel, GraphError, readReel, startReel, uploadReel, type ReelState } from "./graph";
import { PUBLISH_TIMEOUT, published, scheduled, STALE_AFTER, UNCLEAR_CODES } from "./publish";

/**
 * Reels go to Facebook in steps, because Facebook fetches the video from
 * Cloudinary and processes it by itself, which takes longer than one request
 * may last on Netlify. The admin's page asks advanceReel every few seconds
 * until Facebook says the Reel is published or scheduled.
 */

/** How long a send waits for Facebook to take the file. It goes on fetching after that. */
const UPLOAD_WAIT = 4_000;
/** After this, a Reel still uploading has failed. */
const UPLOAD_LIMIT = 10 * 60_000;
/** Answers when the video is gone from Facebook. */
const GONE = new Set([10, 100]);

type Page = { pageId: string; token: string; pageName: string };
type Refused = { refused: number };
const reelUrl = (videoId: string) => `https://www.facebook.com/reel/${encodeURIComponent(videoId)}`;
const isNoMatch = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2002");

/** Sorts a failed request: refused by Facebook, or unclear. */
async function refusal(db: PrismaClient, error: unknown): Promise<Refused | null> {
  if (!(error instanceof GraphError) || UNCLEAR_CODES.has(error.code)) return null;
  if (error.tokenRefused) await markRefused(db);
  return { refused: error.code };
}

/** Takes a failed Reel off Facebook, if it got there. Failure here leaves only an unpublished video. */
async function discard(page: Page, videoId: string | null, timeout: number) {
  if (!videoId) return;
  await deletePost(page, videoId, timeout).catch(() => {});
}

function fail(db: PrismaClient, a: { id: string; contentId: string; title: string }, now: Date, errorCode: number | null, why: string) {
  return db.$transaction([
    db.publishAttempt.update({ where: { id: a.id, state: { in: OPEN_ATTEMPT.state.in } }, data: { state: "FAILED", errorCode, finishedAt: now } }),
    db.activityLog.create({ data: { action: `Reel not published: ${why}`, contentId: a.contentId, contentTitle: a.title } }),
  ]);
}

/** The first step: create the Reel on Facebook and ask it to fetch the video. */
export async function sendReel(
  db: PrismaClient,
  { attemptId, page, videoUrl, timeout, now }: { attemptId: string; page: Page; videoUrl: string; timeout: number; now: () => Date },
): Promise<{ started: string } | Refused | "not-sent"> {
  const failed = (errorCode: number | null) =>
    db.publishAttempt.update({ where: { id: attemptId }, data: { state: "FAILED", errorCode, finishedAt: now() } });
  let videoId: string;
  try {
    videoId = await startReel(page, Math.min(timeout, PUBLISH_TIMEOUT / 2));
  } catch (error) {
    // Nothing is visible on Facebook yet, so even an unclear answer can be tried again.
    const refused = await refusal(db, error);
    await failed(refused?.refused ?? null);
    return refused ?? "not-sent";
  }
  await db.publishAttempt.update({ where: { id: attemptId }, data: { externalId: videoId } });
  try {
    await uploadReel(page, videoId, videoUrl, Math.min(timeout, UPLOAD_WAIT));
  } catch (error) {
    const refused = await refusal(db, error);
    if (refused) {
      await failed(refused.refused);
      await discard(page, videoId, timeout);
      return refused;
    }
    // Stopped waiting: Facebook goes on fetching.
  }
  return { started: attemptId };
}

export type AdvanceResult = "uploading" | "processing" | "published" | "scheduled" | "failed" | "missing" | "not-connected" | Refused | "unclear";

/** Reads where a Reel is on Facebook, takes the next step, and records the result. Safe to call repeatedly. */
export async function advanceReel(
  db: PrismaClient,
  attemptId: string,
  { now = () => new Date(), timeout = PUBLISH_TIMEOUT, timeZone = DEFAULT_TIME_ZONE }: { now?: () => Date; timeout?: number; timeZone?: string } = {},
): Promise<AdvanceResult> {
  const a = await db.publishAttempt.findFirst({
    where: { id: attemptId, ...OPEN_ATTEMPT, reelStep: { not: null } },
    select: { id: true, contentId: true, externalId: true, reelStep: true, scheduledFor: true, message: true, startedAt: true, content: { select: { title: true } } },
  });
  if (!a) return "missing";
  const attempt = { id: a.id, contentId: a.contentId, title: a.content.title };
  const age = now().getTime() - a.startedAt.getTime();
  // The send stopped before Facebook gave the video an ID.
  if (!a.externalId) {
    if (age < STALE_AFTER) return "uploading";
    await fail(db, attempt, now(), null, "Facebook didn't answer").catch(ignoreRace);
    return "failed";
  }
  const videoId = a.externalId;
  const page = await pageAccess(db, now());
  if (!page) return "not-connected";

  let state: ReelState;
  try {
    state = await readReel(page, videoId, timeout);
  } catch (error) {
    if (error instanceof GraphError && GONE.has(error.code)) {
      await fail(db, attempt, now(), error.code, "the video was deleted on Facebook").catch(ignoreRace);
      return "failed";
    }
    return (await refusal(db, error)) ?? "unclear";
  }
  if (state.failed) {
    await fail(db, attempt, now(), null, "Facebook couldn't process the video").catch(ignoreRace);
    await discard(page, videoId, timeout);
    return "failed";
  }

  try {
    if (state.outcome === "published") {
      await db.$transaction(published(db, { ...attempt, attemptId: a.id, postId: videoId, url: reelUrl(videoId), pageName: page.pageName, now: now() }));
      return "published";
    }
    if (state.outcome === "scheduled") {
      const at = state.scheduledFor ?? a.scheduledFor ?? now();
      await db.$transaction(scheduled(db, { ...attempt, attemptId: a.id, postId: videoId, at, message: a.message, pageName: page.pageName, timeZone, now: now() }));
      return "scheduled";
    }
  } catch (error) {
    if (isNoMatch(error)) return "missing";
    throw error;
  }

  if (!state.uploaded) {
    if (age < UPLOAD_LIMIT) return "uploading";
    await fail(db, attempt, now(), null, "Facebook couldn't fetch the video").catch(ignoreRace);
    await discard(page, videoId, timeout);
    return "failed";
  }
  // Uploaded. The finish step is sent once, and again if Facebook seems to have lost it:
  // a video can only be published once, so sending it twice can't post twice.
  const lost = a.reelStep === "PROCESSING" && state.processed && state.outcome === null;
  if (a.reelStep === "UPLOADING" || lost) {
    try {
      await finishReel(page, videoId, { description: a.message, at: a.scheduledFor }, timeout);
    } catch (error) {
      const refused = await refusal(db, error);
      if (!refused) return a.reelStep === "UPLOADING" ? "uploading" : "processing";
      await fail(db, attempt, now(), refused.refused, `Facebook refused it (error ${refused.refused})`).catch(ignoreRace);
      await discard(page, videoId, timeout);
      return refused;
    }
    if (a.reelStep === "UPLOADING")
      await db.publishAttempt.updateMany({ where: { id: a.id, reelStep: "UPLOADING", ...OPEN_ATTEMPT }, data: { reelStep: "PROCESSING" } });
  }
  return "processing";
}

function ignoreRace(error: unknown) {
  if (!isNoMatch(error)) throw error;
}

/** Stops a Reel on its way, and deletes it from Facebook if it got there. */
export async function stopReel(
  db: PrismaClient,
  attemptId: string,
  { now = () => new Date(), timeout = PUBLISH_TIMEOUT }: { now?: () => Date; timeout?: number } = {},
): Promise<null | "missing" | "not-connected" | Refused | "unclear"> {
  const a = await db.publishAttempt.findFirst({
    where: { id: attemptId, ...OPEN_ATTEMPT, reelStep: { not: null } },
    select: { id: true, contentId: true, externalId: true, content: { select: { title: true } } },
  });
  if (!a) return "missing";
  if (a.externalId) {
    const page = await pageAccess(db, now());
    if (!page) return "not-connected";
    try {
      await deletePost(page, a.externalId, timeout);
    } catch (error) {
      if (!(error instanceof GraphError && GONE.has(error.code))) return (await refusal(db, error)) ?? "unclear";
    }
  }
  try {
    await db.$transaction([
      db.publishAttempt.update({ where: { id: a.id, state: { in: OPEN_ATTEMPT.state.in } }, data: { state: "FAILED", finishedAt: now() } }),
      db.activityLog.create({ data: { action: "Reel stopped", contentId: a.contentId, contentTitle: a.content.title } }),
    ]);
  } catch (error) {
    if (isNoMatch(error)) return "missing";
    throw error;
  }
  return null;
}
