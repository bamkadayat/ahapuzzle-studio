import type { ImageRef } from "@/lib/images";
import type { VideoRef } from "@/lib/videos";
import type { PrismaClient } from "@/server/generated/prisma/client";

export const IMAGES_PER_PAGE = 24;
/** The editor offers the newest ones. */
export const MAX_CHOICES = 100;

export const IMAGE_REF = { id: true, url: true, fileName: true, width: true, height: true } as const;
export const VIDEO_REF = { ...IMAGE_REF, durationMs: true, sizeBytes: true } as const;
const IMAGES = { kind: "IMAGE" } as const;
const VIDEOS = { kind: "VIDEO" } as const;
const NEWEST = [{ createdAt: "desc" as const }, { id: "desc" as const }];

export type LibraryImage = ImageRef & { sizeBytes: number; createdAt: Date; usedIn: { id: string; title: string }[] };

export async function listImages(db: PrismaClient, page = 1) {
  const [images, total] = await Promise.all([
    db.mediaAsset.findMany({
      where: IMAGES,
      select: {
        ...IMAGE_REF,
        sizeBytes: true,
        createdAt: true,
        usedBy: { select: { content: { select: { id: true, title: true } } } },
      },
      orderBy: NEWEST,
      take: IMAGES_PER_PAGE,
      skip: (page - 1) * IMAGES_PER_PAGE,
    }),
    db.mediaAsset.count({ where: IMAGES }),
  ]);
  const items: LibraryImage[] = images.map(({ usedBy, ...image }) => ({ ...image, usedIn: usedBy.map((u) => u.content) }));
  return { items, total, page, pages: Math.max(1, Math.ceil(total / IMAGES_PER_PAGE)) };
}

export function listImageChoices(db: PrismaClient): Promise<ImageRef[]> {
  return db.mediaAsset.findMany({ where: IMAGES, select: IMAGE_REF, orderBy: NEWEST, take: MAX_CHOICES });
}

export function getImage(db: PrismaClient, id: string): Promise<ImageRef | null> {
  return db.mediaAsset.findFirst({ where: { id, ...IMAGES }, select: IMAGE_REF });
}

export type LibraryVideo = VideoRef & { createdAt: Date; usedIn: { id: string; title: string }[] };

/** Videos are few and small, so the newest ones are listed without pages. */
export async function listVideos(db: PrismaClient): Promise<LibraryVideo[]> {
  const videos = await db.mediaAsset.findMany({
    where: VIDEOS,
    select: { ...VIDEO_REF, durationMs: true, createdAt: true, usedBy: { select: { content: { select: { id: true, title: true } } } } },
    orderBy: NEWEST,
    take: MAX_CHOICES,
  });
  return videos.map(({ usedBy, durationMs, ...video }) => ({ ...video, durationMs: durationMs ?? 0, usedIn: usedBy.map((u) => u.content) }));
}
