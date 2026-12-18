import type { ReelScript } from "@/lib/domain";
import { canStep, DELETABLE, editRule, missingForReview, type ApprovalStep } from "@/lib/workflow";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { fingerprint } from "./fingerprint";
import type { ContentInput } from "./input";
import { getContent } from "./queries";

/**
 * Database changes to content. Each one is a single Prisma call, which runs in
 * a transaction, so the content and its activity record succeed or fail together.
 */
export type Refusal = "missing" | "locked" | "changed" | "no-image" | "no-video" | "publishing" | "has-history";

/** An attempt that is still running or has an unclear result. Content with one can't change. */
export const OPEN_ATTEMPT = { state: { in: ["PENDING", "UNKNOWN"] } } satisfies Prisma.PublishAttemptWhereInput;
const NOT_PUBLISHING = { publishAttempts: { none: OPEN_ATTEMPT } } satisfies Prisma.ContentWhereInput;

const hasCode = (error: unknown, code: string) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
/** No row matched. */
const isNoMatch = (error: unknown) => hasCode(error, "P2025");
/** A linked row doesn't exist. Here that can only be the image. */
const isNoImage = (error: unknown) => hasCode(error, "P2003");

const withMedia = (imageId: string | null, videoId: string | null) => [
  ...(imageId ? [{ mediaId: imageId, role: "PUZZLE" as const }] : []),
  ...(videoId ? [{ mediaId: videoId, role: "VIDEO" as const }] : []),
];

/** An image must be an image and a video a video, whatever the browser sent. */
async function wrongMedia(db: PrismaClient, imageId: string | null, videoId: string | null): Promise<"no-image" | "no-video" | null> {
  const ids = [imageId, videoId].filter((id): id is string => id !== null);
  if (!ids.length) return null;
  const found = await db.mediaAsset.findMany({ where: { id: { in: ids } }, select: { id: true, kind: true } });
  const kind = (id: string) => found.find((m) => m.id === id)?.kind;
  if (imageId && kind(imageId) !== "IMAGE") return "no-image";
  if (videoId && kind(videoId) !== "VIDEO") return "no-video";
  return null;
}
const withPositions = <T>(items: T[]) => items.map((item, position) => ({ ...item, position }));
const newScript = ({ hook, scenes }: ReelScript) => ({ hook, scenes: { create: withPositions(scenes) } });

export async function createContent(
  db: PrismaClient,
  { options, imageId, videoId, script, ...fields }: ContentInput,
): Promise<{ id: string } | Refusal> {
  const wrong = await wrongMedia(db, imageId, videoId);
  if (wrong) return wrong;
  const creating = db.content.create({
    data: {
      ...fields,
      fingerprint: fingerprint(fields),
      status: "DRAFT",
      options: { create: withPositions(options) },
      script: script ? { create: newScript(script) } : undefined,
      media: { create: withMedia(imageId, videoId) },
      activity: { create: { action: "Created", contentTitle: fields.title } },
    },
    select: { id: true },
  });
  try {
    return await creating;
  } catch (error) {
    if (isNoImage(error)) return "no-image";
    throw error;
  }
}

/** `version` is the `updatedAt` the editor opened with. A newer one means someone else saved since. */
export async function updateContent(
  db: PrismaClient,
  { id, version, content: { options, imageId, videoId, script, ...fields } }: { id: string; version: Date; content: ContentInput },
): Promise<Refusal | null> {
  const wrong = await wrongMedia(db, imageId, videoId);
  if (wrong) return wrong;
  const current = await db.content.findUnique({
    where: { id },
    select: { status: true, script: { select: { contentId: true } }, _count: { select: { publishAttempts: { where: OPEN_ATTEMPT } } } },
  });
  if (!current) return "missing";
  if (current._count.publishAttempts) return "publishing";
  const rule = editRule(current.status);
  if (rule === "locked") return "locked";
  const backToDraft = rule === "returns-to-draft";
  try {
    await db.content.update({
      // The status is checked again here, so a change made in between can't slip through.
      where: { id, status: current.status, updatedAt: version, ...NOT_PUBLISHING },
      data: {
        ...fields,
        fingerprint: fingerprint(fields),
        ...(backToDraft && { status: "DRAFT", approvedAt: null }),
        options: { deleteMany: {}, create: withPositions(options) },
        script: script
          ? { upsert: { create: newScript(script), update: { hook: script.hook, scenes: { deleteMany: {}, create: withPositions(script.scenes) } } } }
          : current.script
            ? { delete: true }
            : undefined,
        media: { deleteMany: { role: { in: ["PUZZLE", "VIDEO"] } }, create: withMedia(imageId, videoId) },
        activity: { create: { action: backToDraft ? "Edited and returned to draft" : "Edited", contentTitle: fields.title } },
      },
      select: { id: true },
    });
    return null;
  } catch (error) {
    if (isNoMatch(error)) return "changed";
    if (isNoImage(error)) return "no-image";
    throw error;
  }
}

/**
 * The activity record stays, with its own copy of the title. Records of posts
 * already removed from Facebook go with the item, with their analytics.
 */
export async function deleteContent(db: PrismaClient, id: string): Promise<Refusal | null> {
  const current = await db.content.findUnique({
    where: { id },
    select: { title: true, _count: { select: { publishAttempts: { where: OPEN_ATTEMPT } } } },
  });
  if (!current) return "missing";
  if (current._count.publishAttempts) return "publishing";
  try {
    // One transaction: if the item can't be deleted, its post records stay too.
    await db.$transaction([
      db.publishedPost.deleteMany({ where: { contentId: id, removedAt: { not: null } } }),
      db.content.delete({ where: { id, status: { in: [...DELETABLE] }, ...NOT_PUBLISHING }, select: { id: true } }),
      db.activityLog.create({ data: { action: "Deleted", contentTitle: current.title } }),
    ]);
    return null;
  } catch (error) {
    if (isNoMatch(error)) return "locked";
    // A post that is still on Facebook keeps its item.
    if (hasCode(error, "P2003")) return "still-live";
    throw error;
  }
}

const STEP_NAME: Record<ApprovalStep, string> = {
  DRAFT: "Returned to draft",
  READY_FOR_REVIEW: "Sent for review",
  APPROVED: "Approved",
};

/**
 * Moves content one approval step. `version` is the `updatedAt` the admin was
 * looking at, so text that changed since then can't be approved by accident.
 * Returns what is missing when the content isn't finished.
 */
export async function takeStep(
  db: PrismaClient,
  { id, version, to }: { id: string; version: Date; to: ApprovalStep },
): Promise<Refusal | "not-allowed" | { missing: string[] } | null> {
  const current = await getContent(db, id);
  if (!current) return "missing";
  if (current.updatedAt.getTime() !== version.getTime()) return "changed";
  if (!canStep(current.status, to)) return "not-allowed";
  if (await db.publishAttempt.count({ where: { contentId: id, ...OPEN_ATTEMPT } })) return "publishing";
  const missing = to === "DRAFT" ? [] : missingForReview(current);
  if (missing.length) return { missing };
  try {
    await db.content.update({
      // Checked again here, so a change made in between can't slip through.
      where: { id, status: current.status, updatedAt: version, ...NOT_PUBLISHING },
      data: {
        status: to,
        approvedAt: to === "APPROVED" ? new Date() : null,
        activity: {
          create: { action: current.status === "IDEA" ? "Draft started" : STEP_NAME[to], contentTitle: current.title },
        },
      },
      select: { id: true },
    });
    return null;
  } catch (error) {
    if (isNoMatch(error)) return "changed";
    throw error;
  }
}
