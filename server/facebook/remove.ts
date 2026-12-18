import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { deleteContent, type Refusal } from "@/server/content/service";
import { markRefused, pageAccess } from "./connection";
import { deletePost, GraphError } from "./graph";
import { PUBLISH_TIMEOUT, UNCLEAR_CODES } from "./publish";

/** Meta's answer when the post no longer exists, for example after it was deleted on Facebook. */
const GONE = 100;

export type RemoveResult = null | "missing" | "not-published" | "not-connected" | { refused: number } | "unclear";

/**
 * Removes a published post from the Page. Studio keeps the item, which goes
 * back to Approved so it can be published again. A post that is already gone
 * on Facebook is recorded the same way.
 */
export async function removeFromFacebook(db: PrismaClient, contentId: string, { now = () => new Date(), timeout = PUBLISH_TIMEOUT } = {}): Promise<RemoveResult> {
  const content = await db.content.findUnique({ where: { id: contentId }, select: { status: true, title: true } });
  if (!content) return "missing";
  const post = await db.publishedPost.findFirst({
    where: { contentId, removedAt: null },
    select: { id: true, externalId: true },
    orderBy: { publishedAt: "desc" },
  });
  if (content.status !== "PUBLISHED" || !post) return "not-published";

  let action = "Removed from Facebook";
  // A post recorded by hand has no ID, so the admin deleted or will delete it on Facebook.
  if (post.externalId) {
    const page = await pageAccess(db, now());
    if (!page) return "not-connected";
    try {
      await deletePost(page, post.externalId, timeout);
    } catch (error) {
      if (!(error instanceof GraphError) || UNCLEAR_CODES.has(error.code)) return "unclear";
      if (error.code !== GONE) {
        if (error.tokenRefused) await markRefused(db);
        return { refused: error.code };
      }
      action = "Recorded as removed from Facebook";
    }
  } else {
    action = "Recorded as removed from Facebook";
  }

  try {
    await db.$transaction([
      db.publishedPost.update({ where: { id: post.id, removedAt: null }, data: { removedAt: now() } }),
      db.content.update({
        where: { id: contentId, status: "PUBLISHED" },
        data: { status: "APPROVED", activity: { create: { action, contentTitle: content.title } } },
      }),
    ]);
  } catch (error) {
    // Another click got there first.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return "not-published";
    throw error;
  }
  return null;
}

/**
 * Deletes the post on Facebook, then the item in Studio. When Facebook refuses
 * or doesn't answer, nothing is deleted, so a live post never loses its record.
 */
export async function deleteEverywhere(
  db: PrismaClient,
  contentId: string,
  options: { now?: () => Date; timeout?: number } = {},
): Promise<Exclude<RemoveResult, null> | { kept: Refusal } | null> {
  const removed = await removeFromFacebook(db, contentId, options);
  if (removed) return removed;
  const refusal = await deleteContent(db, contentId);
  // Rare: it is off Facebook now and Approved again, but something blocked the delete.
  return refusal ? { kept: refusal } : null;
}
