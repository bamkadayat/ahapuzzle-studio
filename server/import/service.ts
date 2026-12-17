import { randomUUID } from "node:crypto";
import type { Status } from "@/lib/domain";
import { fingerprint } from "@/server/content/fingerprint";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { FORMAT_VERSION, readImport, type ImportItem, type ReadItem } from "./format";

/** Where the same puzzle already is. `contentId` is null when it was imported before and then deleted. */
export type Duplicate = { where: "studio"; contentId: string; title: string; status: Status } | { where: "deleted" } | { where: "paste"; position: number };

export type PreviewItem = Omit<ReadItem, "original"> & { duplicate: Duplicate | null };

type Checked = ReadItem & { fingerprint: string; duplicate: Duplicate | null };

async function findDuplicates(db: PrismaClient, items: ReadItem[]): Promise<Checked[]> {
  const marked = items.map((item) => ({ ...item, fingerprint: item.content ? fingerprint(item.content) : "" }));
  const wanted = { fingerprint: { in: marked.filter((i) => i.content).map((i) => i.fingerprint) } };
  const saved = { id: true, title: true, status: true } as const;
  const [contents, imports] = await Promise.all([
    db.content.findMany({ where: wanted, select: { ...saved, fingerprint: true } }),
    // Also finds items that were edited after their import, or deleted.
    db.contentImport.findMany({ where: wanted, select: { fingerprint: true, content: { select: saved } } }),
  ]);
  return marked.map((item, i) => {
    const same = <T extends { fingerprint: string | null }>(row: T) => Boolean(item.content) && row.fingerprint === item.fingerprint;
    const past = imports.filter(same);
    const match = contents.find(same) ?? past.find((p) => p.content)?.content;
    const earlier = marked.slice(0, i).find(same);
    const duplicate: Duplicate | null = match
      ? { where: "studio", contentId: match.id, title: match.title, status: match.status }
      : past.length
        ? { where: "deleted" }
        : earlier
          ? { where: "paste", position: earlier.position }
          : null;
    return { ...item, duplicate };
  });
}

/** Reads a paste without saving anything. */
export async function previewImport(db: PrismaClient, text: string): Promise<{ ok: true; items: PreviewItem[] } | { ok: false; error: string }> {
  const read = readImport(text);
  if (!read.ok) return read;
  const items = await findDuplicates(db, read.items);
  return {
    ok: true,
    items: items.map(({ position, title, content, problems, ignored, duplicate }) => ({ position, title, content, problems, ignored, duplicate })),
  };
}

export type SaveRequest = { importKey: string; text: string; choices: { position: number; duplicateOk: boolean }[] };
/** "invalid": the choice doesn't fit the text. "duplicate": a chosen item already exists and that wasn't accepted. */
export type SaveResult = { ids: string[] } | "invalid" | "duplicate";

/**
 * Saves the chosen items as new drafts, all or none. It only ever adds rows:
 * nothing here can change, approve, schedule or publish existing content.
 */
export async function saveImport(db: PrismaClient, { importKey, text, choices }: SaveRequest): Promise<SaveResult> {
  const before = await findSaved(db, importKey);
  if (before) return before;

  // Read again from the text, so the browser can't send content that skipped the checks.
  const read = readImport(text);
  if (!read.ok) return "invalid";
  const accepted = new Map(choices.map((c) => [c.position, c.duplicateOk]));
  const chosen = read.items.filter((i) => accepted.has(i.position));
  if (!chosen.length || chosen.length !== choices.length || chosen.some((i) => !i.content)) return "invalid";
  const items = await findDuplicates(db, chosen);
  if (items.some((i) => i.duplicate && !accepted.get(i.position))) return "duplicate";

  const rows = items.map((item) => ({ ...item, id: randomUUID(), content: item.content as ImportItem }));
  const scripts = rows.flatMap(({ id, content }) => (content.script ? [{ contentId: id, ...content.script }] : []));
  try {
    // One insert per table, so twenty items take as many round trips as one.
    await db.$transaction([
      db.content.createMany({
        data: rows.map(({ id, fingerprint, content: c }) => ({
          id,
          fingerprint,
          origin: "CHATGPT",
          status: "DRAFT",
          format: c.format,
          language: c.language,
          title: c.title,
          category: c.category,
          type: c.type,
          difficulty: c.difficulty,
          question: c.question,
          answer: c.answer,
          explanation: c.explanation,
          caption: c.caption,
          hashtags: c.hashtags,
        })),
      }),
      db.contentOption.createMany({
        data: rows.flatMap(({ id, content }) => content.options.map((o, position) => ({ contentId: id, position, ...o }))),
      }),
      db.reelScript.createMany({ data: scripts.map(({ contentId, hook }) => ({ contentId, hook })) }),
      db.reelScene.createMany({
        data: scripts.flatMap(({ contentId, scenes }) => scenes.map((scene, position) => ({ contentId, position, ...scene }))),
      }),
      db.contentImport.createMany({
        data: rows.map(({ id, position, original, fingerprint }) => ({
          importKey,
          position,
          formatVersion: FORMAT_VERSION,
          original,
          fingerprint,
          contentId: id,
        })),
      }),
      db.activityLog.createMany({
        data: rows.map(({ id, content }) => ({ action: "Imported from ChatGPT", contentId: id, contentTitle: content.title })),
      }),
    ]);
  } catch (error) {
    // The same import arrived twice at once, and the other one won.
    const saved = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && (await findSaved(db, importKey));
    if (saved) return saved;
    throw error;
  }
  return { ids: rows.map((r) => r.id) };
}

async function findSaved(db: PrismaClient, importKey: string): Promise<{ ids: string[] } | null> {
  const rows = await db.contentImport.findMany({ where: { importKey }, select: { contentId: true }, orderBy: { position: "asc" } });
  return rows.length ? { ids: rows.flatMap((r) => r.contentId ?? []) } : null;
}
