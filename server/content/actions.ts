"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { formatList } from "@/lib/format";
import { getAdmin } from "@/server/auth/session";
import { db } from "@/server/data/db";
import { CreateRequest, DeleteRequest, StepRequest, UpdateRequest } from "./input";
import { createContent, deleteContent, takeStep, updateContent, type Refusal } from "./service";

/** `fields` maps a field name to its problem. */
export type SaveResult = { ok: true; id: string } | { ok: false; error: string; fields?: Record<string, string> };

const REFUSED: Record<Refusal, string> = {
  missing: "This content no longer exists. It may have been deleted.",
  locked: "Scheduled and published posts can't be changed or deleted.",
  "no-image": "The chosen image or video was deleted. Choose another one, then save again.",
  "no-video": "The chosen video was deleted. Upload it again, then save.",
  "has-history": "This was published on Facebook before, so it is kept for the record. You can edit it or leave it.",
  publishing: "This is being published to Facebook, or the result is unclear. Settle that on this page first.",
  changed: "This content was changed somewhere else after you opened it. Copy your text, reload the page, then try again.",
};
// An error instead of a redirect, so nothing typed in the form is lost.
const SIGNED_OUT = { ok: false, error: "You're signed out. Sign in again in another tab, then come back and try again." } as const;

function invalid(error: z.ZodError): SaveResult {
  const fields: Record<string, string> = {};
  for (const { path, message } of error.issues) if (path[0] === "content" && path[1]) fields[String(path[1])] ??= message;
  return { ok: false, error: "Check the marked fields. Nothing was saved.", fields };
}

/** Arguments come from the browser, so they are `unknown` until checked. */
export async function createContentAction(request: unknown): Promise<SaveResult> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = CreateRequest.safeParse(request);
  if (!parsed.success) return invalid(parsed.error);
  return save(async () => {
    const result = await createContent(db(), parsed.data.content);
    return typeof result === "string" ? { ok: false, error: REFUSED[result] } : { ok: true, id: result.id };
  });
}

export async function updateContentAction(request: unknown): Promise<SaveResult> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = UpdateRequest.safeParse(request);
  if (!parsed.success) return invalid(parsed.error);
  return save(async () => {
    const refusal = await updateContent(db(), parsed.data);
    return refusal ? { ok: false, error: REFUSED[refusal] } : { ok: true, id: parsed.data.id };
  });
}

export async function deleteContentAction(request: unknown): Promise<SaveResult> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = DeleteRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: REFUSED.missing };
  return save(async () => {
    const refusal = await deleteContent(db(), parsed.data.id);
    return refusal ? { ok: false, error: REFUSED[refusal] } : { ok: true, id: parsed.data.id };
  });
}

/** Start a draft, send for review, approve, or return to draft. */
export async function takeStepAction(request: unknown): Promise<SaveResult> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = StepRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return save(async () => {
    const refusal = await takeStep(db(), parsed.data);
    if (!refusal) return { ok: true, id: parsed.data.id };
    if (refusal === "changed") return { ok: false, error: "This content changed after you opened it. Reload the page and check it again." };
    if (refusal === "not-allowed") return { ok: false, error: "This step isn't possible from the current status. Reload the page." };
    if (typeof refusal === "object") return { ok: false, error: `This isn't finished. Add ${formatList(refusal.missing)} first.` };
    return { ok: false, error: REFUSED[refusal] };
  });
}

async function save(change: () => Promise<SaveResult>): Promise<SaveResult> {
  try {
    const result = await change();
    // Every page shows content, so pages kept in the browser are out of date.
    if (result.ok) revalidatePath("/", "layout");
    return result;
  } catch (error) {
    // Only the type, because the message can contain what was typed.
    console.error("Saving content failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, error: "We couldn't save this right now. Nothing was changed, so try again in a minute." };
  }
}
