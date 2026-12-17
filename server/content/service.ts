import type { Status } from "@/lib/domain";
import { DELETABLE, editRule } from "@/lib/workflow";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import type { ContentInput } from "./input";

/**
 * Database changes to content. Each one is a single Prisma call, which runs in
 * a transaction, so the content and its activity record succeed or fail together.
 */
export type Refusal = "missing" | "locked" | "changed" | "no-image";

const hasCode = (error: unknown, code: string) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
/** No row matched. */
const isNoMatch = (error: unknown) => hasCode(error, "P2025");
/** A linked row doesn't exist. Here that can only be the image. */
const isNoImage = (error: unknown) => hasCode(error, "P2003");

const withRole = (mediaId: string | null) => (mediaId ? [{ mediaId, role: "PUZZLE" as const }] : []);
const withPositions = (options: ContentInput["options"]) => options.map((o, position) => ({ ...o, position }));

export async function createContent(
  db: PrismaClient,
  { options, imageId, ...fields }: ContentInput,
  status: Extract<Status, "IDEA" | "DRAFT">,
): Promise<{ id: string } | Refusal> {
  const creating = db.content.create({
    data: {
      ...fields,
      status,
      options: { create: withPositions(options) },
      media: { create: withRole(imageId) },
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
  { id, version, content: { options, imageId, ...fields } }: { id: string; version: Date; content: ContentInput },
): Promise<Refusal | null> {
  const current = await db.content.findUnique({ where: { id }, select: { status: true } });
  if (!current) return "missing";
  const rule = editRule(current.status);
  if (rule === "locked") return "locked";
  const backToDraft = rule === "returns-to-draft";
  try {
    await db.content.update({
      // The status is checked again here, so a change made in between can't slip through.
      where: { id, status: current.status, updatedAt: version },
      data: {
        ...fields,
        ...(backToDraft && { status: "DRAFT", approvedAt: null }),
        options: { deleteMany: {}, create: withPositions(options) },
        media: { deleteMany: { role: "PUZZLE" }, create: withRole(imageId) },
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

/** The activity record stays, with its own copy of the title. */
export async function deleteContent(db: PrismaClient, id: string): Promise<Refusal | null> {
  const current = await db.content.findUnique({ where: { id }, select: { title: true } });
  if (!current) return "missing";
  try {
    await db.$transaction([
      db.content.delete({ where: { id, status: { in: [...DELETABLE] } }, select: { id: true } }),
      db.activityLog.create({ data: { action: "Deleted", contentTitle: current.title } }),
    ]);
    return null;
  } catch (error) {
    if (isNoMatch(error)) return "locked";
    throw error;
  }
}
