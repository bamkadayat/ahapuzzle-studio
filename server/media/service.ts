import { IMAGE_TYPES, type ImageRef } from "@/lib/images";
import { reelProblems, VIDEO_TYPE, type VideoRef } from "@/lib/videos";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { IMAGE_REF, VIDEO_REF } from "./queries";
import * as storage from "./storage";

/** Adds an uploaded file to the library. Doing it twice gives the same image. */
export async function saveImage(
  db: PrismaClient,
  { storageKey, fileName }: { storageKey: string; fileName: string },
): Promise<ImageRef | null> {
  const stored = await storage.findStored(storageKey);
  if (!stored) return null;
  const { format, ...details } = stored;
  return db.mediaAsset.upsert({
    where: { storageKey },
    create: { ...details, storageKey, fileName, fileType: IMAGE_TYPES[format] },
    update: {},
    select: IMAGE_REF,
  });
}

/**
 * Adds an uploaded video to the library, if it can be a Reel. One that can't
 * is deleted from Cloudinary again, and the reasons are returned.
 */
export async function saveVideo(
  db: PrismaClient,
  { storageKey, fileName }: { storageKey: string; fileName: string },
): Promise<{ video: VideoRef } | { problems: string[] } | null> {
  const stored = await storage.findStoredVideo(storageKey);
  if (!stored) {
    // Something arrived that isn't a readable MP4. It succeeds when nothing did.
    await storage.removeStored(storageKey, "video");
    return null;
  }
  const problems = reelProblems(stored);
  if (problems.length) {
    await storage.removeStored(storageKey, "video");
    return { problems };
  }
  const { url, width, height, durationMs, sizeBytes } = stored;
  const video = await db.mediaAsset.upsert({
    where: { storageKey },
    create: { url, width, height, durationMs, sizeBytes, storageKey, fileName, fileType: VIDEO_TYPE, kind: "VIDEO" },
    update: {},
    select: VIDEO_REF,
  });
  return { video: { ...video, durationMs: video.durationMs ?? 0 } };
}

/**
 * The database refuses to remove an image or video that content uses. The file is
 * removed inside the transaction, so if that fails the image stays listed.
 */
export async function deleteImage(db: PrismaClient, id: string): Promise<"missing" | "in-use" | null> {
  try {
    await db.$transaction(
      async (tx) => {
        const { storageKey, kind } = await tx.mediaAsset.delete({ where: { id }, select: { storageKey: true, kind: true } });
        await storage.removeStored(storageKey, kind === "VIDEO" ? "video" : "image");
      },
      { timeout: 15_000 },
    );
    return null;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") return "missing";
      if (error.code === "P2003") return "in-use";
    }
    throw error;
  }
}
