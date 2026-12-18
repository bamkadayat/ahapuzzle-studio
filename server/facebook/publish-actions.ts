"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { zonedMoment } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/defaults";
import { formatList } from "@/lib/format";
import { publishError } from "@/lib/post-text";
import { getAdmin } from "@/server/auth/session";
import { db } from "@/server/data/db";
import { findLostSchedule, publish, settle } from "./publish";
import { refreshAnalytics } from "./analytics";
import { advanceReel, stopReel } from "./reel";
import { cancelSchedule, checkSchedules, moveSchedule, type CancelResult, type MoveResult } from "./schedule";
import { deleteEverywhere, removeFromFacebook, type RemoveResult } from "./remove";

type Result = { ok: true } | { ok: false; error: string };
const SIGNED_OUT: Result = { ok: false, error: "You're signed out. Sign in again in another tab, then try once more." };
const Id = z.string().min(1).max(64);

const PublishRequest = z.object({ id: Id, version: z.coerce.date() });
const RemoveRequest = z.object({ id: Id });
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

type Answer = Awaited<ReturnType<typeof publish>>;

function publishMessage(result: Exclude<Answer, { url: string } | { scheduledFor: Date } | { started: string }>, later: boolean): string {
  if (typeof result === "object" && "refused" in result) return publishError(result.refused);
  if (typeof result === "object" && "badTime" in result) return result.badTime;
  if (typeof result === "object") return `This isn't finished. Add ${formatList(result.missing)} first.`;
  const MESSAGES: Record<typeof result, string> = {
    missing: "This content no longer exists.",
    changed: "This content changed after you opened it. Reload the page and check it again.",
    "not-approved": later ? "Only approved content can be scheduled." : "Only approved content can be published.",
    "not-sent": "Facebook didn't answer, so nothing was sent. Try again in a minute.",
    "not-connected": "Facebook isn't connected, or needs reconnecting. Open Settings first.",
    busy: "This is already being sent to Facebook, or its result is unclear. Reload the page.",
    unclear: later
      ? "Facebook didn't answer in time, so it may or may not be scheduled. Reload the page, then select Check Facebook."
      : "Facebook didn't answer in time, so the post may or may not be live. Check your Page before you do anything else. Nothing will be retried by itself.",
  };
  return MESSAGES[result];
}

export async function publishAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = PublishRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const result = await publish(db(), parsed.data);
    if (typeof result === "object" && ("url" in result || "scheduledFor" in result || "started" in result)) return { ok: true };
    return { ok: false, error: publishMessage(result, false) };
  }, "We couldn't publish this right now. Reload the page and check its status before trying again.");
}

/** `at` is the date-time field's text, in the Studio's time zone. */
const ScheduleRequest = z.object({ id: Id, version: z.coerce.date(), at: z.string().max(20) });

function readTime(at: string): Date | null {
  return zonedMoment(at, DEFAULT_TIME_ZONE);
}

export async function scheduleAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = ScheduleRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  const at = readTime(parsed.data.at);
  if (!at) return { ok: false, error: "Choose a date and a time." };
  return run(async () => {
    const result = await publish(db(), { ...parsed.data, at }, { timeZone: DEFAULT_TIME_ZONE });
    if (typeof result === "object" && ("url" in result || "scheduledFor" in result || "started" in result)) return { ok: true };
    return { ok: false, error: publishMessage(result, true) };
  }, "We couldn't schedule this right now. Reload the page and check its status before trying again.");
}

const MoveRequest = z.object({ id: Id, at: z.string().max(20) });

export async function moveScheduleAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = MoveRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  const at = readTime(parsed.data.at);
  if (!at) return { ok: false, error: "Choose a date and a time." };
  return run(async () => {
    const result = await moveSchedule(db(), { contentId: parsed.data.id, at });
    if (result === null) return { ok: true };
    if (typeof result === "object" && "badTime" in result) return { ok: false, error: result.badTime };
    return { ok: false, error: scheduleMessage(result) };
  }, "We couldn't change the date right now. Reload the page and check it before trying again.");
}

export async function cancelScheduleAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = RemoveRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const result = await cancelSchedule(db(), parsed.data.id);
    return result === null ? { ok: true } : { ok: false, error: scheduleMessage(result) };
  }, "We couldn't cancel it right now. Reload the page and check it before trying again.");
}

function scheduleMessage(result: Exclude<CancelResult | MoveResult, null | { badTime: string }>): string {
  if (typeof result === "object") return `Facebook refused (error ${result.refused}). Nothing was changed. Try again, or change it in Meta Business Suite.`;
  const MESSAGES: Record<typeof result, string> = {
    missing: "This isn't scheduled any more. Reload the page.",
    "too-late": "It's about to be published, so it can't be changed now. Reload the page in a minute.",
    "not-connected": "Facebook isn't connected, or needs reconnecting. Open Settings first.",
    unclear: "Facebook didn't answer in time. Reload the page to see the current time, then try again. Trying again is safe.",
  };
  return MESSAGES[result];
}

const FindRequest = z.object({ attemptId: Id });

/** After an unclear answer to scheduling, looks for the post in the Page's scheduled posts. */
export async function findLostScheduleAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = FindRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const result = await findLostSchedule(db(), parsed.data.attemptId, { timeZone: DEFAULT_TIME_ZONE });
    if (result === "scheduled" || result === "not-scheduled") return { ok: true };
    if (typeof result === "object") return { ok: false, error: `Facebook refused to show its scheduled posts (error ${result.refused}).` };
    const MESSAGES: Record<typeof result, string> = {
      missing: "This was already checked. Reload the page.",
      running: "Facebook may still answer. Wait a minute, then check.",
      "too-late": "Its time is too close to check this way. Look at your Page, then answer below.",
      "not-connected": "Facebook isn't connected, or needs reconnecting. Open Settings first.",
      unclear: "Facebook didn't answer in time. Try again in a minute.",
    };
    return { ok: false, error: MESSAGES[result] };
  }, "We couldn't check Facebook right now. Try again in a minute.");
}

/** Asks Facebook about scheduled posts whose time has come. Safe to call often. */
export async function checkSchedulesAction(): Promise<{ changed: boolean }> {
  if (!(await getAdmin())) return { changed: false };
  try {
    const { published, gone } = await checkSchedules(db());
    if (published || gone) revalidatePath("/", "layout");
    return { changed: published + gone > 0 };
  } catch (error) {
    console.error("Checking schedules failed:", error instanceof Error ? error.name : "unknown error");
    return { changed: false };
  }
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

const ReelRequest = z.object({ attemptId: Id });

/** Takes a Reel's next step. The page calls this every few seconds while the Reel is on its way. */
export async function advanceReelAction(request: unknown): Promise<{ step: "uploading" | "processing" | "done" } | { error: string }> {
  if (!(await getAdmin())) return { error: "You're signed out. Sign in again in another tab, then reload this page." };
  const parsed = ReelRequest.safeParse(request);
  if (!parsed.success) return { error: "This request isn't valid. Reload the page, then try again." };
  try {
    const result = await advanceReel(db(), parsed.data.attemptId, { timeZone: DEFAULT_TIME_ZONE });
    if (result === "uploading" || result === "processing") return { step: result };
    // Facebook didn't answer this time: the next check asks again.
    if (result === "unclear") return { step: "processing" };
    revalidatePath("/", "layout");
    if (result === "not-connected") return { error: "Facebook isn't connected, or needs reconnecting. Open Settings first." };
    if (typeof result === "object") return { error: publishError(result.refused) };
    return { step: "done" };
  } catch (error) {
    console.error("Checking a Reel failed:", error instanceof Error ? error.name : "unknown error");
    return { step: "processing" };
  }
}

export async function stopReelAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = ReelRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "This request isn't valid. Reload the page, then try again." };
  return run(async () => {
    const result = await stopReel(db(), parsed.data.attemptId);
    if (result === null || result === "missing") return { ok: true };
    if (result === "not-connected") return { ok: false, error: "Facebook isn't connected, or needs reconnecting. Open Settings first." };
    if (result === "unclear") return { ok: false, error: "Facebook didn't answer. Nothing was changed. Try again in a minute." };
    return { ok: false, error: `Facebook refused to delete it (error ${result.refused}). Nothing was changed.` };
  }, "We couldn't stop it right now. Reload the page and try again.");
}

export type AnalyticsAnswer =
  | { updated: number; more: boolean }
  | { problem: "not-connected" | "permissions" | "refused" | "failed" };

/** Brings published posts' numbers up to date from Facebook. `force` asks again even when fresh. */
export async function refreshAnalyticsAction(request: unknown): Promise<AnalyticsAnswer> {
  if (!(await getAdmin())) return { problem: "failed" };
  const force = z.object({ force: z.boolean() }).safeParse(request).data?.force ?? false;
  try {
    const result = await refreshAnalytics(db(), { force });
    if (result === "not-connected") return { problem: "not-connected" };
    if ("missingPermissions" in result) return { problem: "permissions" };
    if ("refused" in result) return { problem: "refused" };
    if (result.updated) revalidatePath("/analytics");
    return { updated: result.updated, more: result.stale > 0 && !force };
  } catch (error) {
    console.error("Updating analytics failed:", error instanceof Error ? error.name : "unknown error");
    return { problem: "failed" };
  }
}
