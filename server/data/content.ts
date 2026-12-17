import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { DEFAULT_TIME_ZONE } from "@/lib/defaults";
import type { Activity, Category, Content, MediaAsset, Status } from "@/lib/domain";
import { requireAdmin } from "@/server/auth/session";
import { buildSampleData } from "./sample";

/**
 * The only module pages use to read data. Phase 4 swaps the bodies for Prisma
 * queries and keeps these signatures. Every read checks the session first.
 */
const load = cache(async () => {
  await requireAdmin();
  await connection();
  const now = new Date();
  return { now, ...buildSampleData(now) };
});

export async function getNow(): Promise<Date> {
  return (await load()).now;
}

/** The zone for every date on screen. Dates are stored in UTC. */
export async function getTimeZone(): Promise<string> {
  await requireAdmin();
  return DEFAULT_TIME_ZONE;
}

export type ContentFilter = { q?: string; category?: Category; status?: Status };

export async function listContent(filter: ContentFilter = {}): Promise<Content[]> {
  const q = filter.q?.trim().toLowerCase();
  return (await load()).contents
    .filter(
      (c) =>
        (!filter.category || c.category === filter.category) &&
        (!filter.status || c.status === filter.status) &&
        (!q || [c.title, c.question, c.caption, ...c.hashtags].some((t) => t.toLowerCase().includes(q))),
    )
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export async function getContent(id: string): Promise<Content | undefined> {
  return (await load()).contents.find((c) => c.id === id);
}

export async function listMedia(): Promise<MediaAsset[]> {
  return [...(await load()).media].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function listActivity(limit: number): Promise<Activity[]> {
  return (await load()).activity.slice(0, limit);
}
