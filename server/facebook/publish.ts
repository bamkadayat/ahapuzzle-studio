import { formatDateTime } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/defaults";
import { postText, publishableImage, reelText } from "@/lib/post-text";
import { scheduleProblem } from "@/lib/schedule";
import { missingForReview } from "@/lib/workflow";
import { OPEN_ATTEMPT } from "@/server/content/service";
import { getContent } from "@/server/content/queries";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { markRefused, pageAccess } from "./connection";
import { GraphError, listScheduled, publishPost } from "./graph";
import { sendReel } from "./reel";

/**
 * Publishing one approved post, only when the admin asks. Each attempt is
 * saved before Facebook is called, and an unclear result is never retried
 * here: the admin checks the Page and says what happened.
 */
const NETWORK = "FACEBOOK";
/** Netlify stops a request after about 10 seconds, so Facebook gets less. */
export const PUBLISH_TIMEOUT = 8_500;
/** A running attempt older than this lost its answer. */
export const STALE_AFTER = 60_000;
/** Meta's own "unknown" and "temporarily unavailable" errors: the post may still be live. */
export const UNCLEAR_CODES = new Set([1, 2]);

export type PublishResult =
  | { url: string }
  | { scheduledFor: Date }
  | { badTime: string }
  | "missing"
  | "changed"
  | "not-approved"
  | { missing: string[] }
  | "not-connected"
  | "busy"
  | { refused: number }
  | "unclear"
  /** A Reel is on its way: Facebook fetches and processes it, and advanceReel follows it. */
  | { started: string }
  /** Facebook didn't answer before anything was created there. */
  | "not-sent";

const postUrl = (postId: string) => `https://www.facebook.com/${encodeURIComponent(postId)}`;
const isUnique = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

export async function publish(
  db: PrismaClient,
  { id, version, at }: { id: string; version: Date; at?: Date },
  { now = () => new Date(), timeout = PUBLISH_TIMEOUT, timeZone = DEFAULT_TIME_ZONE } = {},
): Promise<PublishResult> {
  const content = await getContent(db, id);
  if (!content) return "missing";
  if (content.updatedAt.getTime() !== version.getTime()) return "changed";
  if (content.status !== "APPROVED") return "not-approved";
  const missing = missingForReview(content);
  if (missing.length) return { missing };
  const badTime = at && scheduleProblem(at, now());
  if (badTime) return { badTime };
  const page = await pageAccess(db, now());
  if (!page) return "not-connected";

  const reel = content.format === "REEL" && content.video ? { videoUrl: content.video.url } : null;
  const post = reel
    ? { message: reelText(content), imageUrl: null, ...reel, reelStep: "UPLOADING" as const }
    : { message: postText(content), imageUrl: content.image ? publishableImage(content.image.url) : null };
  let attemptId: string;
  try {
    ({ id: attemptId } = await db.publishAttempt.create({
      data: { contentId: id, network: NETWORK, pageId: page.pageId, ...post, scheduledFor: at ?? null, startedAt: now() },
      select: { id: true },
    }));
  } catch (error) {
    if (isUnique(error)) return "busy";
    throw error;
  }
  const finish = (data: Prisma.PublishAttemptUpdateInput) =>
    db.publishAttempt.update({ where: { id: attemptId }, data: { ...data, finishedAt: now() } });

  // The text may have changed just before the attempt was saved. Edits are blocked from here on.
  const still = await db.content.count({ where: { id, status: "APPROVED", updatedAt: version } });
  if (!still) {
    await finish({ state: "FAILED" });
    return "changed";
  }

  if (reel) return sendReel(db, { attemptId, page, videoUrl: reel.videoUrl, timeout, now });

  let postId: string;
  try {
    postId = await publishPost(page, post, timeout, at);
  } catch (error) {
    if (error instanceof GraphError && !UNCLEAR_CODES.has(error.code)) {
      await finish({ state: "FAILED", errorCode: error.code });
      if (error.tokenRefused) await markRefused(db);
      return { refused: error.code };
    }
    await finish({ state: "UNKNOWN", errorCode: error instanceof GraphError ? error.code : null });
    return "unclear";
  }

  if (at) {
    await db.$transaction(scheduled(db, { attemptId, contentId: id, title: content.title, postId, at, message: post.message, pageName: page.pageName, timeZone, now: now() }));
    return { scheduledFor: at };
  }
  const url = postUrl(postId);
  await db.$transaction(published(db, { attemptId, contentId: id, title: content.title, postId, url, pageName: page.pageName, now: now() }));
  return { url };
}

/** Records that a post is live. Used after a send, and once Facebook has published a Reel. */
export function published(
  db: PrismaClient,
  p: { attemptId: string; contentId: string; title: string; postId: string; url: string; pageName: string; now: Date },
) {
  return [
    db.publishAttempt.update({ where: { id: p.attemptId }, data: { state: "SUCCEEDED", externalId: p.postId, finishedAt: p.now } }),
    db.publishedPost.create({ data: { contentId: p.contentId, network: NETWORK, externalId: p.postId, url: p.url, publishedAt: p.now } }),
    db.content.update({
      where: { id: p.contentId, status: "APPROVED" },
      data: { status: "PUBLISHED", activity: { create: { action: `Published on ${p.pageName}`, contentTitle: p.title } } },
    }),
  ];
}

/** Records that Facebook accepted a post for later. Used after a send, after finding a lost answer, and for Reels. */
export function scheduled(
  db: PrismaClient,
  s: { attemptId: string; contentId: string; title: string; postId: string; at: Date; message: string; pageName: string; timeZone: string; now: Date },
) {
  return [
    db.publishAttempt.update({ where: { id: s.attemptId }, data: { state: "SUCCEEDED", externalId: s.postId, finishedAt: s.now } }),
    db.scheduledPost.create({
      data: {
        contentId: s.contentId, network: NETWORK, scheduledAt: s.at, timeZone: s.timeZone, method: "FACEBOOK",
        caption: s.message, idempotencyKey: s.attemptId, externalId: s.postId,
      },
    }),
    db.content.update({
      where: { id: s.contentId, status: "APPROVED" },
      data: {
        status: "SCHEDULED",
        activity: { create: { action: `Scheduled on ${s.pageName} for ${formatDateTime(s.at, s.timeZone)}`, contentTitle: s.title } },
      },
    }),
  ];
}

/**
 * After an unclear answer to scheduling: Studio looks in the Page's scheduled
 * posts for the same text and time. Found, it is recorded as scheduled; not
 * found, as not scheduled, and the item can be scheduled again.
 */
export async function findLostSchedule(
  db: PrismaClient,
  attemptId: string,
  { now = new Date(), timeout = PUBLISH_TIMEOUT, timeZone = DEFAULT_TIME_ZONE } = {},
): Promise<"missing" | "running" | "too-late" | "not-connected" | "scheduled" | "not-scheduled" | { refused: number } | "unclear"> {
  const attempt = await db.publishAttempt.findFirst({
    where: { id: attemptId, ...OPEN_ATTEMPT, scheduledFor: { not: null }, reelStep: null },
    select: { contentId: true, state: true, startedAt: true, scheduledFor: true, message: true, content: { select: { title: true } } },
  });
  if (!attempt?.scheduledFor) return "missing";
  if (attempt.state === "PENDING" && now.getTime() - attempt.startedAt.getTime() < STALE_AFTER) return "running";
  // Once its time is near, it may leave the scheduled list by being published.
  if (attempt.scheduledFor.getTime() - now.getTime() < 2 * 60_000) return "too-late";
  const page = await pageAccess(db, now);
  if (!page) return "not-connected";
  let found;
  try {
    found = (await listScheduled(page, timeout)).find(
      (p) => p.message === attempt.message && p.at !== null && Math.abs(p.at.getTime() - attempt.scheduledFor!.getTime()) < 60_000,
    );
  } catch (error) {
    if (error instanceof GraphError && !UNCLEAR_CODES.has(error.code)) {
      if (error.tokenRefused) await markRefused(db);
      return { refused: error.code };
    }
    return "unclear";
  }
  const title = attempt.content.title;
  try {
    if (found) {
      await db.$transaction(
        scheduled(db, { attemptId, contentId: attempt.contentId, title, postId: found.id, at: attempt.scheduledFor, message: attempt.message, pageName: page.pageName, timeZone, now }),
      );
      return "scheduled";
    }
    await db.$transaction([
      db.publishAttempt.update({ where: { id: attemptId, state: { in: OPEN_ATTEMPT.state.in } }, data: { state: "FAILED", finishedAt: now } }),
      db.activityLog.create({ data: { action: "Checked: not scheduled on Facebook", contentId: attempt.contentId, contentTitle: title } }),
    ]);
    return "not-scheduled";
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2002")) return "missing";
    throw error;
  }
}

export type Publishing = {
  /** The live post, if any. */
  published: { url: string | null; publishedAt: Date } | null;
  /** "running": just sent. "unclear": the admin must check the Page. `scheduledFor` when it was meant for later. */
  open: { id: string; state: "running" | "unclear"; startedAt: Date; scheduledFor: Date | null; reel: "UPLOADING" | "PROCESSING" | null } | null;
  /** Waiting on Facebook to publish it. */
  scheduled: { at: Date; timeZone: string } | null;
  lastError: { code: number | null; at: Date } | null;
};

export async function getPublishing(db: PrismaClient, contentId: string, now = new Date()): Promise<Publishing> {
  const [published, latest, schedule] = await Promise.all([
    db.publishedPost.findFirst({ where: { contentId, removedAt: null }, select: { url: true, publishedAt: true }, orderBy: { publishedAt: "desc" } }),
    db.publishAttempt.findFirst({
      where: { contentId },
      select: { id: true, state: true, errorCode: true, startedAt: true, finishedAt: true, scheduledFor: true, reelStep: true },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    }),
    db.scheduledPost.findFirst({ where: { contentId, state: "ACTIVE" }, select: { scheduledAt: true, timeZone: true }, orderBy: { scheduledAt: "desc" } }),
  ]);
  // A Reel takes longer than other posts, and its progress is read from Facebook.
  const running = latest?.state === "PENDING" && (latest.reelStep !== null || now.getTime() - latest.startedAt.getTime() < STALE_AFTER);
  return {
    published,
    open:
      latest && (latest.state === "PENDING" || latest.state === "UNKNOWN")
        ? { id: latest.id, state: running ? "running" : "unclear", startedAt: latest.startedAt, scheduledFor: latest.scheduledFor, reel: latest.reelStep }
        : null,
    scheduled: schedule && { at: schedule.scheduledAt, timeZone: schedule.timeZone },
    lastError: latest?.state === "FAILED" ? { code: latest.errorCode, at: latest.finishedAt ?? latest.startedAt } : null,
  };
}

const FACEBOOK_LINK = /^https:\/\/(www\.|m\.|web\.)?(facebook|fb)\.com\/\S+$/;

/**
 * The admin checked the Page after an unclear result. A running attempt can't
 * be settled yet, because its answer may still come.
 */
export async function settle(
  db: PrismaClient,
  { attemptId, link }: { attemptId: string; link: string | null },
  now = new Date(),
): Promise<"missing" | "running" | "bad-link" | null> {
  const attempt = await db.publishAttempt.findFirst({
    // A Reel's progress is read from Facebook instead.
    where: { id: attemptId, ...OPEN_ATTEMPT, reelStep: null },
    select: { contentId: true, state: true, startedAt: true, content: { select: { title: true } } },
  });
  if (!attempt) return "missing";
  if (attempt.state === "PENDING" && now.getTime() - attempt.startedAt.getTime() < STALE_AFTER) return "running";
  if (link !== null && !FACEBOOK_LINK.test(link)) return "bad-link";
  const closed = { id: attemptId, state: { in: OPEN_ATTEMPT.state.in } };
  const title = attempt.content.title;
  try {
    if (link === null) {
      await db.$transaction([
        db.publishAttempt.update({ where: closed, data: { state: "FAILED", finishedAt: now } }),
        db.activityLog.create({ data: { action: "Checked: not on Facebook", contentId: attempt.contentId, contentTitle: title } }),
      ]);
    } else {
      await db.$transaction([
        db.publishAttempt.update({ where: closed, data: { state: "SUCCEEDED", finishedAt: now } }),
        db.publishedPost.create({ data: { contentId: attempt.contentId, network: NETWORK, url: link, publishedAt: attempt.startedAt } }),
        db.content.update({
          where: { id: attempt.contentId, status: "APPROVED" },
          data: { status: "PUBLISHED", activity: { create: { action: "Checked: published on Facebook", contentTitle: title } } },
        }),
      ]);
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2002")) return "missing";
    throw error;
  }
  return null;
}
