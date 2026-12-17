import type { ImageRef } from "@/lib/images";
import type { PrismaClient } from "@/server/generated/prisma/client";

export const IMAGES_PER_PAGE = 24;
/** The editor offers the newest ones. */
export const MAX_CHOICES = 100;

export const IMAGE_REF = { id: true, url: true, fileName: true, width: true, height: true } as const;
const NEWEST = [{ createdAt: "desc" as const }, { id: "desc" as const }];

export type LibraryImage = ImageRef & { sizeBytes: number; createdAt: Date; usedIn: { id: string; title: string }[] };

export async function listImages(db: PrismaClient, page = 1) {
  const [images, total] = await Promise.all([
    db.mediaAsset.findMany({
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
    db.mediaAsset.count(),
  ]);
  const items: LibraryImage[] = images.map(({ usedBy, ...image }) => ({ ...image, usedIn: usedBy.map((u) => u.content) }));
  return { items, total, page, pages: Math.max(1, Math.ceil(total / IMAGES_PER_PAGE)) };
}

export function listImageChoices(db: PrismaClient): Promise<ImageRef[]> {
  return db.mediaAsset.findMany({ select: IMAGE_REF, orderBy: NEWEST, take: MAX_CHOICES });
}

export function getImage(db: PrismaClient, id: string): Promise<ImageRef | null> {
  return db.mediaAsset.findUnique({ where: { id }, select: IMAGE_REF });
}
