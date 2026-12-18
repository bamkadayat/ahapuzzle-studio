import type { PrismaClient } from "@/server/generated/prisma/client";
import { markRefused, pageAccess } from "./connection";
import { GraphError, inspectToken, readNumbers } from "./graph";
import { PUBLISH_TIMEOUT } from "./publish";

/**
 * Brings each published post's numbers up to date from Facebook, a few posts
 * at a time. Facebook's numbers are stored as they are: one it doesn't give is
 * stored as unknown, never as 0.
 */

/** Numbers for one post are asked for at most this often. */
export const FRESH_FOR = 60 * 60_000;
/** Each refresh asks about at most this many posts, to stay within Netlify's time. */
const AT_MOST = 5;
/** Facebook keeps post insights for about two years; older posts aren't asked about. */
const OLDEST = 730 * 86_400_000;

export type RefreshResult = { updated: number; stale: number } | "not-connected" | { missingPermissions: string[] } | { refused: number };

export async function refreshAnalytics(
  db: PrismaClient,
  { now = () => new Date(), timeout = PUBLISH_TIMEOUT, force = false }: { now?: () => Date; timeout?: number; force?: boolean } = {},
): Promise<RefreshResult> {
  const fresh = new Date(now().getTime() - (force ? 0 : FRESH_FOR));
  const where = {
    removedAt: null,
    externalId: { not: null },
    publishedAt: { gte: new Date(now().getTime() - OLDEST) },
    analytics: { none: { recordedAt: { gt: fresh } } },
  };
  const [due, stale] = await Promise.all([
    db.publishedPost.findMany({
      where,
      select: { id: true, externalId: true, content: { select: { format: true } }, analytics: { select: { id: true, recordedAt: true }, orderBy: { recordedAt: "desc" }, take: 1 } },
      orderBy: { publishedAt: "desc" },
      take: AT_MOST,
    }),
    db.publishedPost.count({ where }),
  ]);
  if (!due.length) return { updated: 0, stale: 0 };
  const page = await pageAccess(db, now());
  if (!page) return "not-connected";
  // Error 10 means both "no permission" and "post deleted", so permissions are checked first.
  const { analyticsMissing } = await inspectToken(page.token);
  if (analyticsMissing.length) return { missingPermissions: analyticsMissing };

  let updated = 0;
  for (const post of due) {
    let numbers;
    try {
      numbers = await readNumbers(page, { postId: post.externalId!, reel: post.content.format === "REEL" }, timeout);
    } catch (error) {
      if (error instanceof GraphError && error.tokenRefused) {
        await markRefused(db);
        return { refused: error.code };
      }
      // Facebook didn't answer: the next refresh asks again.
      break;
    }
    // One row a day per post, kept up to date during the day.
    const latest = post.analytics[0];
    const sameDay = latest && latest.recordedAt.toISOString().slice(0, 10) === now().toISOString().slice(0, 10);
    if (sameDay) await db.postAnalytics.update({ where: { id: latest.id }, data: { ...numbers, recordedAt: now() } });
    else await db.postAnalytics.create({ data: { publishedPostId: post.id, ...numbers, recordedAt: now() } });
    updated++;
  }
  return { updated, stale: stale - updated };
}
