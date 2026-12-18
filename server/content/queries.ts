import type {
  Activity,
  CalendarEvent,
  Category,
  Content,
  ContentSummary,
  Language,
  PublishedPost,
  Status,
} from "@/lib/domain";
import type { ImageRef } from "@/lib/images";
import type { Prisma, PrismaClient } from "@/server/generated/prisma/client";
import { IMAGE_REF, VIDEO_REF } from "@/server/media/queries";

/**
 * Database reads. Each one selects only the columns a page shows and has a
 * limit. `server/data/content.ts` adds the login check; pages use that file.
 */
export const PAGE_SIZE = 20;

/** The puzzle image. There is at most one per item. */
const IMAGE = { where: { role: "PUZZLE" }, select: { media: { select: IMAGE_REF } } } satisfies Prisma.Content$mediaArgs;
const OPTIONS = { select: { text: true, isCorrect: true }, orderBy: { position: "asc" } } as const;
const SCRIPT = {
  select: {
    hook: true,
    scenes: { select: { narration: true, onScreenText: true, visual: true, seconds: true }, orderBy: { position: "asc" } },
  },
} as const;
const SUMMARY = { id: true, title: true, category: true, format: true, language: true, status: true, updatedAt: true, media: IMAGE } as const;

/** The image and, for a reel, the video. */
const MEDIA = {
  where: { role: { in: ["PUZZLE", "VIDEO"] } },
  select: { role: true, media: { select: VIDEO_REF } },
} satisfies Prisma.Content$mediaArgs;

function withImage<T extends { media: { media: ImageRef }[] }>({ media, ...row }: T) {
  return { ...row, image: media[0]?.media ?? null };
}

type MediaRow = { role: string; media: { id: string; url: string; fileName: string; width: number; height: number; durationMs: number | null; sizeBytes: number } };
function withMedia<T extends { media: MediaRow[] }>({ media, ...row }: T) {
  const image = media.find((m) => m.role === "PUZZLE")?.media;
  const video = media.find((m) => m.role === "VIDEO")?.media;
  return {
    ...row,
    image: image ? { id: image.id, url: image.url, fileName: image.fileName, width: image.width, height: image.height } : null,
    video: video ? { ...video, durationMs: video.durationMs ?? 0 } : null,
  };
}

// The id breaks ties, so an item can't appear on two pages.
const NEWEST = [{ updatedAt: "desc" }, { id: "desc" }] satisfies Prisma.ContentOrderByWithRelationInput[];

export type ContentFilter = { q?: string; category?: Category; status?: Status; language?: Language };
export type ContentPage = { items: ContentSummary[]; total: number; page: number; pages: number };

export async function listContent(db: PrismaClient, filter: ContentFilter, page = 1): Promise<ContentPage> {
  const q = filter.q?.trim();
  const where: Prisma.ContentWhereInput = {
    category: filter.category,
    status: filter.status,
    language: filter.language,
    OR: q ? [{ title: { contains: q } }, { question: { contains: q } }, { hashtags: { contains: q } }] : undefined,
  };
  const [items, total] = await Promise.all([
    db.content.findMany({ where, select: SUMMARY, orderBy: NEWEST, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    db.content.count({ where }),
  ]);
  return { items: items.map(withImage), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getContent(db: PrismaClient, id: string): Promise<Content | null> {
  const row = await db.content.findUnique({
    where: { id },
    include: { media: MEDIA, options: OPTIONS, script: SCRIPT },
  });
  return row && withMedia(row);
}

/** What ChatGPT sent, before any edits. Null for content made here. */
export async function getOriginal(db: PrismaClient, contentId: string): Promise<string | null> {
  const row = await db.contentImport.findUnique({ where: { contentId }, select: { original: true } });
  return row && JSON.stringify(JSON.parse(row.original), null, 2);
}

export type ReviewItem = Pick<
  Content,
  "id" | "title" | "category" | "format" | "language" | "script" | "video" | "status" | "updatedAt" | "type" | "image" | "question" | "options" | "answer" | "caption" | "hashtags"
>;

/** The ones waiting longest come first. */
export async function listForReview(db: PrismaClient): Promise<{ items: ReviewItem[]; total: number }> {
  const where = { status: "READY_FOR_REVIEW" } as const;
  const [rows, total] = await Promise.all([
    db.content.findMany({
      where,
      select: { ...SUMMARY, media: MEDIA, type: true, question: true, answer: true, caption: true, hashtags: true, options: OPTIONS, script: SCRIPT },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: PAGE_SIZE,
    }),
    db.content.count({ where }),
  ]);
  return { items: rows.map(withMedia), total };
}

export type Counts = { byStatus: Partial<Record<Status, number>>; byCategory: Partial<Record<Category, number>> };

export async function countContent(db: PrismaClient): Promise<Counts> {
  const [statuses, categories] = await Promise.all([
    db.content.groupBy({ by: "status", _count: { _all: true } }),
    db.content.groupBy({ by: "category", _count: { _all: true } }),
  ]);
  return {
    byStatus: Object.fromEntries(statuses.map((r) => [r.status, r._count._all])),
    byCategory: Object.fromEntries(categories.map((r) => [r.category, r._count._all])),
  };
}

export async function listRecent(db: PrismaClient, take: number): Promise<ContentSummary[]> {
  return (await db.content.findMany({ select: SUMMARY, orderBy: NEWEST, take })).map(withImage);
}

const ACTIVITY = { id: true, action: true, contentId: true, contentTitle: true, createdAt: true } as const;
const LATEST = [{ createdAt: "desc" as const }, { id: "desc" as const }];

export function listActivity(db: PrismaClient, take: number): Promise<Activity[]> {
  return db.activityLog.findMany({ select: ACTIVITY, orderBy: LATEST, take });
}

export function listContentActivity(db: PrismaClient, contentId: string): Promise<Activity[]> {
  return db.activityLog.findMany({ where: { contentId }, select: ACTIVITY, orderBy: LATEST, take: PAGE_SIZE });
}

export async function listActivityPage(db: PrismaClient, page: number) {
  const [items, total] = await Promise.all([
    db.activityLog.findMany({ select: ACTIVITY, orderBy: LATEST, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    db.activityLog.count(),
  ]);
  return { items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

const MAX_EVENTS = 500;

export async function listEvents(db: PrismaClient, range: { from: Date; to: Date }): Promise<CalendarEvent[]> {
  const between = { gte: range.from, lt: range.to };
  const content = { select: { title: true } };
  const [scheduled, published] = await Promise.all([
    db.scheduledPost.findMany({
      where: { state: "ACTIVE", scheduledAt: between },
      select: { id: true, contentId: true, scheduledAt: true, content },
      orderBy: { scheduledAt: "asc" },
      take: MAX_EVENTS,
    }),
    db.publishedPost.findMany({
      where: { publishedAt: between, removedAt: null },
      select: { id: true, contentId: true, publishedAt: true, content },
      orderBy: { publishedAt: "asc" },
      take: MAX_EVENTS,
    }),
  ]);
  return [
    ...scheduled.map((p) => ({ id: p.id, contentId: p.contentId, title: p.content.title, at: p.scheduledAt, kind: "scheduled" as const })),
    ...published.map((p) => ({ id: p.id, contentId: p.contentId, title: p.content.title, at: p.publishedAt, kind: "published" as const })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

export async function listUpcoming(db: PrismaClient, take: number): Promise<CalendarEvent[]> {
  const posts = await db.scheduledPost.findMany({
    where: { state: "ACTIVE" },
    select: { id: true, contentId: true, scheduledAt: true, content: { select: { title: true } } },
    orderBy: { scheduledAt: "asc" },
    take,
  });
  return posts.map((p) => ({ id: p.id, contentId: p.contentId, title: p.content.title, at: p.scheduledAt, kind: "scheduled" }));
}

/** The newest published posts, each with its latest metrics. */
export async function listPublished(db: PrismaClient): Promise<PublishedPost[]> {
  const posts = await db.publishedPost.findMany({
    where: { removedAt: null },
    select: {
      id: true,
      contentId: true,
      publishedAt: true,
      content: { select: { title: true } },
      analytics: {
        select: { reach: true, views: true, reactions: true, comments: true, shares: true },
        orderBy: { recordedAt: "desc" },
        take: 1,
      },
    },
    orderBy: { publishedAt: "desc" },
    take: PAGE_SIZE,
  });
  return posts.map(({ content, analytics, ...post }) => ({ ...post, title: content.title, metrics: analytics[0] ?? null }));
}
