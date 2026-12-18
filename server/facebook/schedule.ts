import { formatDateTime } from "@/lib/dates";
import { scheduleProblem } from "@/lib/schedule";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { markRefused, pageAccess } from "./connection";
import { deletePost, GraphError, readPost, readReel, reschedulePost } from "./graph";
import { PUBLISH_TIMEOUT, UNCLEAR_CODES } from "./publish";

/**
 * Posts that Facebook publishes at a chosen time. Studio only asks Facebook to
 * schedule, move or cancel them when the admin says so, and later checks what
 * Facebook did.
 */
const NETWORK = "FACEBOOK";
/** Meta's answers when a post is gone: 100 when deleting it, 10 when reading it (tested 2026-12-18). */
const GONE = new Set([10, 100]);
/** Too close to the time, Facebook may already be publishing it. */
const LAST_CHANCE = 60_000;
/** Each check asks Facebook about at most this many posts, to stay within Netlify's time. */
const CHECK_AT_MOST = 5;

type Options = { now?: () => Date; timeout?: number };
type Refused = { refused: number };
const isNoMatch = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";

async function active(db: PrismaClient, contentId: string) {
  return db.scheduledPost.findFirst({
    where: { contentId, state: "ACTIVE", content: { status: "SCHEDULED" } },
    select: { id: true, scheduledAt: true, timeZone: true, externalId: true, content: { select: { title: true } } },
  });
}

/** Runs one Facebook request, sorting its failure into refused or unclear. */
async function ask<T>(db: PrismaClient, work: () => Promise<T>): Promise<{ ok: T } | Refused | "unclear"> {
  try {
    return { ok: await work() };
  } catch (error) {
    if (!(error instanceof GraphError) || UNCLEAR_CODES.has(error.code)) return "unclear";
    if (error.tokenRefused) await markRefused(db);
    return { refused: error.code };
  }
}

export type CancelResult = null | "missing" | "too-late" | "not-connected" | Refused | "unclear";

/** Takes it off Facebook's schedule. The item goes back to Approved. */
export async function cancelSchedule(db: PrismaClient, contentId: string, { now = () => new Date(), timeout = PUBLISH_TIMEOUT }: Options = {}): Promise<CancelResult> {
  const schedule = await active(db, contentId);
  if (!schedule) return "missing";
  if (schedule.scheduledAt.getTime() - now().getTime() < LAST_CHANCE) return "too-late";
  if (schedule.externalId) {
    const page = await pageAccess(db, now());
    if (!page) return "not-connected";
    const answer = await ask(db, () => deletePost(page, schedule.externalId!, timeout));
    if (answer === "unclear") return answer;
    // Already gone, for example deleted in Meta Business Suite, is what was wanted.
    if ("refused" in answer && !GONE.has(answer.refused)) return answer;
  }
  try {
    await db.$transaction([
      db.scheduledPost.update({ where: { id: schedule.id, state: "ACTIVE" }, data: { state: "CANCELLED" } }),
      db.content.update({
        where: { id: contentId, status: "SCHEDULED" },
        data: { status: "APPROVED", activity: { create: { action: "Schedule cancelled", contentTitle: schedule.content.title } } },
      }),
    ]);
  } catch (error) {
    if (isNoMatch(error)) return "missing";
    throw error;
  }
  return null;
}

export type MoveResult = null | "missing" | "too-late" | { badTime: string } | "not-connected" | Refused | "unclear";

/** Moves it to another time, on Facebook first. */
export async function moveSchedule(
  db: PrismaClient,
  { contentId, at }: { contentId: string; at: Date },
  { now = () => new Date(), timeout = PUBLISH_TIMEOUT }: Options = {},
): Promise<MoveResult> {
  const schedule = await active(db, contentId);
  if (!schedule) return "missing";
  if (schedule.scheduledAt.getTime() - now().getTime() < LAST_CHANCE) return "too-late";
  const badTime = scheduleProblem(at, now());
  if (badTime) return { badTime };
  if (schedule.externalId) {
    const page = await pageAccess(db, now());
    if (!page) return "not-connected";
    const answer = await ask(db, () => reschedulePost(page, schedule.externalId!, at, timeout));
    if (answer === "unclear" || "refused" in answer) return answer;
  }
  try {
    await db.$transaction([
      db.scheduledPost.update({ where: { id: schedule.id, state: "ACTIVE", scheduledAt: schedule.scheduledAt }, data: { scheduledAt: at } }),
      db.activityLog.create({
        data: { action: `Moved to ${formatDateTime(at, schedule.timeZone)}`, contentId, contentTitle: schedule.content.title },
      }),
    ]);
  } catch (error) {
    if (isNoMatch(error)) return "missing";
    throw error;
  }
  return null;
}

/**
 * Asks Facebook about scheduled posts whose time has come, oldest first. A
 * published one becomes Published here, with its link. One deleted on Facebook
 * goes back to Approved. One that isn't out yet is left, and its time is
 * corrected if it was moved on Facebook.
 */
export async function checkSchedules(
  db: PrismaClient,
  { now = () => new Date(), timeout = PUBLISH_TIMEOUT, contentId }: Options & { contentId?: string } = {},
): Promise<{ published: number; gone: number; waiting: number }> {
  const result = { published: 0, gone: 0, waiting: 0 };
  const due = await db.scheduledPost.findMany({
    where: { state: "ACTIVE", externalId: { not: null }, scheduledAt: { lte: now() }, ...(contentId && { contentId }) },
    select: { id: true, contentId: true, scheduledAt: true, externalId: true, content: { select: { title: true, format: true } } },
    orderBy: { scheduledAt: "asc" },
    take: CHECK_AT_MOST,
  });
  if (!due.length) return result;
  const page = await pageAccess(db, now());
  if (!page) return result;

  for (const post of due) {
    // A Reel is a video on Facebook, and reports its state differently from a post.
    const reel = post.content.format === "REEL";
    const answer = await ask(db, async () => {
      if (!reel) return readPost(page, post.externalId!, timeout);
      const state = await readReel(page, post.externalId!, timeout);
      return { isPublished: state.outcome === "published", scheduledFor: state.scheduledFor };
    });
    if (answer === "unclear") break;
    const title = post.content.title;
    try {
      if ("refused" in answer) {
        if (!GONE.has(answer.refused)) break;
        await db.$transaction([
          db.scheduledPost.update({ where: { id: post.id, state: "ACTIVE" }, data: { state: "CANCELLED", lastError: "Deleted on Facebook" } }),
          db.content.update({
            where: { id: post.contentId, status: "SCHEDULED" },
            data: { status: "APPROVED", activity: { create: { action: "The scheduled post was deleted on Facebook", contentTitle: title } } },
          }),
        ]);
        result.gone++;
      } else if (answer.ok.isPublished) {
        await db.$transaction([
          db.scheduledPost.update({ where: { id: post.id, state: "ACTIVE" }, data: { state: "COMPLETED" } }),
          db.publishedPost.create({
            data: {
              contentId: post.contentId, scheduledPostId: post.id, network: NETWORK, externalId: post.externalId,
              url: `https://www.facebook.com/${reel ? "reel/" : ""}${encodeURIComponent(post.externalId!)}`, publishedAt: post.scheduledAt,
            },
          }),
          db.content.update({
            where: { id: post.contentId, status: "SCHEDULED" },
            data: { status: "PUBLISHED", activity: { create: { action: `Published on ${page.pageName} as scheduled`, contentTitle: title } } },
          }),
        ]);
        result.published++;
      } else {
        // Not out yet. If it was moved on Facebook, follow it.
        const moved = answer.ok.scheduledFor;
        if (moved && moved.getTime() !== post.scheduledAt.getTime())
          await db.scheduledPost.update({ where: { id: post.id, state: "ACTIVE" }, data: { scheduledAt: moved } });
        result.waiting++;
      }
    } catch (error) {
      // Another check got there first.
      if (isNoMatch(error) || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) continue;
      throw error;
    }
  }
  return result;
}
