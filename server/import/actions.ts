"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MAX_IMPORT_ITEMS, MAX_IMPORT_LENGTH } from "@/lib/content-limits";
import { getAdmin } from "@/server/auth/session";
import { db } from "@/server/data/db";
import { previewImport, saveImport, type PreviewItem } from "./service";

type Failure = { ok: false; error: string };
const SIGNED_OUT: Failure = { ok: false, error: "You're signed out. Sign in again in another tab, then come back and try again." };

const Text = z.string().min(1, "Paste the block from ChatGPT.").max(MAX_IMPORT_LENGTH, "This text is too long. Import fewer items at a time.");
const PreviewRequest = z.object({ text: Text });
const SaveRequest = z.object({
  importKey: z.uuid(),
  text: Text,
  choices: z
    .array(z.object({ position: z.int().min(0).max(MAX_IMPORT_ITEMS - 1), duplicateOk: z.boolean() }))
    .min(1)
    .max(MAX_IMPORT_ITEMS)
    .refine((choices) => new Set(choices.map((c) => c.position)).size === choices.length),
});

function failed(error: unknown): Failure {
  // Only the type, because the message can contain the pasted text.
  console.error("Import failed:", error instanceof Error ? error.name : "unknown error");
  return { ok: false, error: "We couldn't do this right now. Nothing was saved, so try again in a minute." };
}

export async function previewImportAction(request: unknown): Promise<{ ok: true; items: PreviewItem[] } | Failure> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = PreviewRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    return await previewImport(db(), parsed.data.text);
  } catch (error) {
    return failed(error);
  }
}

export async function saveImportAction(request: unknown): Promise<{ ok: true; ids: string[] } | Failure> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = SaveRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "Choose at least one item, then try again." };
  try {
    const result = await saveImport(db(), parsed.data);
    if (result === "invalid") return { ok: false, error: "The text changed after the preview. Check it again before saving." };
    if (result === "duplicate") return { ok: false, error: "One of these items already exists in Studio. Check the list again. Nothing was saved." };
    revalidatePath("/", "layout");
    return { ok: true, ids: result.ids };
  } catch (error) {
    return failed(error);
  }
}
