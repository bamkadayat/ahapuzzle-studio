"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formatList } from "@/lib/format";
import { publishError } from "@/lib/post-text";
import { getAdmin } from "@/server/auth/session";
import { db } from "@/server/data/db";
import { publish, settle } from "./publish";
import { deleteEverywhere, removeFromFacebook, type RemoveResult } from "./remove";

type Result = { ok: true } | { ok: false; error: string };
const SIGNED_OUT: Result = { ok: false, error: "You're signed out. Sign in again in another tab, then try once more." };
const Id = z.string().min(1).max(64);

const PublishRequest = z.object({ id: Id, version: z.coerce.date() });
const SettleRequest = z.object({ attemptId: Id, link: z.string().trim().max(500).nullable() });

async function run(work: () => Promise<Result>, failure: string): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    // Only the type. Tokens are never in errors, and this keeps it that way.
    console.error("Publishing failed:", error instanceof Error ? error.name : "unknown error");
    return { ok: false, error: failure };
  } finally {
    revalidatePath("/", "layout");
  }
}

export async function publishAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = PublishRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const result = await publish(db(), parsed.data);
    if (typeof result === "object" && "url" in result) return { ok: true };
    if (typeof result === "object" && "refused" in result) return { ok: false, error: publishError(result.refused) };
    if (typeof result === "object") return { ok: false, error: `This isn't finished. Add ${formatList(result.missing)} first.` };
    const MESSAGES: Record<typeof result, string> = {
      missing: "This content no longer exists.",
      changed: "This content changed after you opened it. Reload the page and check it again.",
      "not-approved": "Only approved content can be published.",
      reel: "Reels can be published once video upload is added.",
      "not-connected": "Facebook isn't connected, or needs reconnecting. Open Settings first.",
      busy: "This is already being published, or its result is unclear. Reload the page.",
      unclear:
        "Facebook didn't answer in time, so the post may or may not be live. Check your Page before you do anything else. Nothing will be retried by itself.",
    };
    return { ok: false, error: MESSAGES[result] };
  }, "We couldn't publish this right now. Reload the page and check its status before trying again.");
}

export async function settleAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = SettleRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const refusal = await settle(db(), { attemptId: parsed.data.attemptId, link: parsed.data.link || null });
    if (refusal === "bad-link") return { ok: false, error: "Paste the link of the post on Facebook. It starts with https://www.facebook.com/." };
    if (refusal === "running") return { ok: false, error: "Facebook may still answer. Wait a minute, then reload the page." };
    if (refusal === "missing") return { ok: false, error: "This was already settled. Reload the page." };
    return { ok: true };
  }, "We couldn't save this right now. Try again in a minute.");
}

const RemoveRequest = z.object({ id: Id });

export async function removeAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = RemoveRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const result = await removeFromFacebook(db(), parsed.data.id);
    return result === null ? { ok: true } : { ok: false, error: removeError(result) };
  }, "We couldn't remove it right now. Check the Page, then try again.");
}

function removeError(result: Exclude<RemoveResult, null>): string {
  if (typeof result === "object")
    return `Facebook refused to remove it (error ${result.refused}). Remove it on the Page instead, then try again here.`;
  const MESSAGES: Record<typeof result, string> = {
    missing: "This content no longer exists.",
    "not-published": "This isn't published on Facebook any more. Reload the page.",
    "not-connected": "Facebook isn't connected, or needs reconnecting. Open Settings first.",
    unclear: "Facebook didn't answer in time. Check the Page, then try again. Trying again is safe.",
  };
  return MESSAGES[result];
}

/** Deletes the post on Facebook, then the item. Nothing in Studio is deleted unless Facebook confirmed. */
export async function deleteEverywhereAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = RemoveRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const result = await deleteEverywhere(db(), parsed.data.id);
    if (result === null) return { ok: true };
    if (typeof result === "object" && "kept" in result)
      return { ok: false, error: "It was removed from Facebook and is back to Approved, but we couldn't delete it here. Reload the page, then select Delete again." };
    return { ok: false, error: `Nothing was deleted. ${removeError(result)}` };
  }, "We couldn't finish this. Reload the page to see what changed, then try again.");
}
