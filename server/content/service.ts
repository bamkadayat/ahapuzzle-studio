import type { Status } from "@/lib/domain";
import { DELETABLE, editRule } from "@/lib/workflow";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import type { ContentInput } from "./input";

/**
 * Database changes to content. Each one is a single Prisma call, which runs in
 * a transaction, so the content and its activity record succeed or fail together.
 */
export type Refusal = "missing" | "locked" | "changed";

/** Prisma's code for "no row matched". */
const isNoMatch = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";

const withPositions = (options: ContentInput["options"]) => options.map((o, position) => ({ ...o, position }));

export async function createContent(
  db: PrismaClient,
  { options, ...fields }: ContentInput,
  status: Extract<Status, "IDEA" | "DRAFT">,
): Promise<string> {
  const { id } = await db.content.create({
    data: {
      ...fields,
      status,
      options: { create: withPositions(options) },
      activity: { create: { action: "Created", contentTitle: fields.title } },
    },
    select: { id: true },
  });
  return id;
}

/** `version` is the `updatedAt` the editor opened with. A newer one means someone else saved since. */
export async function updateContent(
  db: PrismaClient,
  { id, version, content: { options, ...fields } }: { id: string; version: Date; content: ContentInput },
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
        activity: { create: { action: backToDraft ? "Edited and returned to draft" : "Edited", contentTitle: fields.title } },
      },
      select: { id: true },
    });
    return null;
  } catch (error) {
    if (isNoMatch(error)) return "changed";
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
