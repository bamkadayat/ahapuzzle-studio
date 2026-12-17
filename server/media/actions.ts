"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ImageRef } from "@/lib/images";
import { getAdmin } from "@/server/auth/session";
import { db } from "@/server/data/db";
import { deleteImage, saveImage } from "./service";
import { allowUpload, STORAGE_KEY, type UploadPermission } from "./storage";

type Failure = { ok: false; error: string };

const SIGNED_OUT: Failure = { ok: false, error: "You're signed out. Sign in again in another tab, then come back and try again." };

const SaveRequest = z.object({
  storageKey: z.string().regex(STORAGE_KEY),
  fileName: z.string().trim().min(1).transform((name) => name.slice(-120)),
});
const DeleteRequest = z.object({ id: z.string().min(1).max(64) });

async function attempt<T extends { ok: true }>(work: () => Promise<T | Failure>, error: string): Promise<T | Failure> {
  try {
    return await work();
  } catch (cause) {
    console.error("Image request failed:", cause instanceof Error ? cause.name : "unknown error");
    return { ok: false, error };
  }
}

/** Step 1 of an upload. The browser then sends the file straight to Cloudinary. */
export async function allowUploadAction(): Promise<{ ok: true; permission: UploadPermission } | Failure> {
  if (!(await getAdmin())) return SIGNED_OUT;
  return attempt(async () => ({ ok: true, permission: allowUpload() }), "Image storage isn't set up. Check CLOUDINARY_URL.");
}

/** Step 2, once the file has arrived. */
export async function saveImageAction(request: unknown): Promise<{ ok: true; image: ImageRef } | Failure> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = SaveRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This upload isn't valid. Try again." };
  return attempt<{ ok: true; image: ImageRef }>(async () => {
    const image = await saveImage(db(), parsed.data);
    if (!image) return { ok: false, error: "The image didn't arrive. Try again." };
    revalidatePath("/", "layout");
    return { ok: true, image };
  }, "The image was uploaded, but we couldn't add it to your library. Try again in a minute.");
}

export async function deleteImageAction(request: unknown): Promise<{ ok: true } | Failure> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = DeleteRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This image no longer exists." };
  return attempt<{ ok: true }>(async () => {
    const refusal = await deleteImage(db(), parsed.data.id);
    if (refusal === "in-use") return { ok: false, error: "This image is used in content. Remove it there first." };
    if (refusal === "missing") return { ok: false, error: "This image no longer exists." };
    revalidatePath("/", "layout");
    return { ok: true };
  }, "We couldn't delete the image right now. Nothing was changed, so try again in a minute.");
}
