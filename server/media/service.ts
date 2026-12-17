import { IMAGE_TYPES, type ImageRef } from "@/lib/images";
import { Prisma, type PrismaClient } from "@/server/generated/prisma/client";
import { IMAGE_REF } from "./queries";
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
 * The database refuses to remove an image that content uses. The file is
 * removed inside the transaction, so if that fails the image stays listed.
 */
export async function deleteImage(db: PrismaClient, id: string): Promise<"missing" | "in-use" | null> {
  try {
    await db.$transaction(
      async (tx) => {
        const { storageKey } = await tx.mediaAsset.delete({ where: { id }, select: { storageKey: true } });
        await storage.removeStored(storageKey);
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
