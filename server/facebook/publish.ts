import { postText, publishableImage } from "@/lib/post-text";
import { missingForReview } from "@/lib/workflow";
import { OPEN_ATTEMPT } from "@/server/content/service";
import { getContent } from "@/server/content/queries";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { markRefused, pageAccess } from "./connection";
import { GraphError, publishPost } from "./graph";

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
  | "missing"
  | "changed"
  | "not-approved"
  | "reel"
  | { missing: string[] }
  | "not-connected"
  | "busy"
  | { refused: number }
  | "unclear";

const postUrl = (postId: string) => `https://www.facebook.com/${encodeURIComponent(postId)}`;
const isUnique = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

export async function publish(
  db: PrismaClient,
  { id, version }: { id: string; version: Date },
  { now = () => new Date(), timeout = PUBLISH_TIMEOUT } = {},
): Promise<PublishResult> {
  const content = await getContent(db, id);
  if (!content) return "missing";
  if (content.updatedAt.getTime() !== version.getTime()) return "changed";
  if (content.status !== "APPROVED") return "not-approved";
  if (content.format === "REEL") return "reel";
  const missing = missingForReview(content);
  if (missing.length) return { missing };
  const page = await pageAccess(db, now());
  if (!page) return "not-connected";

  const post = { message: postText(content), imageUrl: content.image ? publishableImage(content.image.url) : null };
  let attemptId: string;
  try {
    ({ id: attemptId } = await db.publishAttempt.create({
      data: { contentId: id, network: NETWORK, pageId: page.pageId, ...post, startedAt: now() },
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

  let postId: string;
  try {
    postId = await publishPost(page, post, timeout);
  } catch (error) {
    if (error instanceof GraphError && !UNCLEAR_CODES.has(error.code)) {
      await finish({ state: "FAILED", errorCode: error.code });
      if (error.tokenRefused) await markRefused(db);
      return { refused: error.code };
    }
    await finish({ state: "UNKNOWN", errorCode: error instanceof GraphError ? error.code : null });
    return "unclear";
  }

  const url = postUrl(postId);
  await db.$transaction([
    db.publishAttempt.update({ where: { id: attemptId }, data: { state: "SUCCEEDED", externalId: postId, finishedAt: now() } }),
    db.publishedPost.create({ data: { contentId: id, network: NETWORK, externalId: postId, url, publishedAt: now() } }),
    db.content.update({
      where: { id },
      data: { status: "PUBLISHED", activity: { create: { action: `Published on ${page.pageName}`, contentTitle: content.title } } },
    }),
  ]);
  return { url };
}

export type Publishing = {
  /** The live post, if any. */
  published: { url: string | null; publishedAt: Date } | null;
  /** "running": just sent. "unclear": the admin must check the Page. */
  open: { id: string; state: "running" | "unclear"; startedAt: Date } | null;
  lastError: { code: number | null; at: Date } | null;
  /** It was on Facebook at some point, so Studio keeps it for the record. */
  everPublished: boolean;
};

export async function getPublishing(db: PrismaClient, contentId: string, now = new Date()): Promise<Publishing> {
  const [published, anyPost, latest] = await Promise.all([
    db.publishedPost.findFirst({ where: { contentId, removedAt: null }, select: { url: true, publishedAt: true }, orderBy: { publishedAt: "desc" } }),
    db.publishedPost.findFirst({ where: { contentId }, select: { id: true } }),
    db.publishAttempt.findFirst({
      where: { contentId },
      select: { id: true, state: true, errorCode: true, startedAt: true, finishedAt: true },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    }),
  ]);
  const running = latest?.state === "PENDING" && now.getTime() - latest.startedAt.getTime() < STALE_AFTER;
  return {
    published,
    everPublished: anyPost !== null,
    open:
      latest && (latest.state === "PENDING" || latest.state === "UNKNOWN")
        ? { id: latest.id, state: running ? "running" : "unclear", startedAt: latest.startedAt }
        : null,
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
    where: { id: attemptId, ...OPEN_ATTEMPT },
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
