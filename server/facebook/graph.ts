import { createHmac } from "node:crypto";
import { z } from "zod";

/**
 * The only module that talks to Meta. Tokens and the app secret are passed in
 * and out here, but never logged and never put in an error.
 */
const VERSION = "v27.0";
const GRAPH = `https://graph.facebook.com/${VERSION}`;
const TIMEOUT = 10_000;

export const PERMISSIONS = ["pages_show_list", "pages_read_engagement", "pages_manage_posts"] as const;
/** Only for analytics. Without them publishing still works, and Analytics asks to connect again. */
export const ANALYTICS_PERMISSIONS = ["read_insights", "pages_read_user_content"] as const;

/** Meta said no. `code` is Meta's error number. */
export class GraphError extends Error {
  override name = "GraphError";
  constructor(readonly code: number) {
    super(`Meta answered with error ${code}.`);
  }
  /** 190: the token expired, or the permission was withdrawn. */
  get tokenRefused() {
    return this.code === 190;
  }
}

function app() {
  const { META_APP_ID: id, META_APP_SECRET: secret, META_REDIRECT_URI: redirectUri } = process.env;
  if (!id || !secret || !redirectUri) throw new Error("META_APP_ID, META_APP_SECRET or META_REDIRECT_URI is missing.");
  return { id, secret, redirectUri, token: `${id}|${secret}` };
}

export function isConfigured(): boolean {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.META_REDIRECT_URI);
}

async function send<T>(
  schema: z.ZodType<T>,
  method: "GET" | "POST" | "DELETE",
  path: string,
  params: Record<string, string>,
  timeout = TIMEOUT,
): Promise<T> {
  const fields = new URLSearchParams(params);
  const response = await fetch(method === "POST" ? `${GRAPH}/${path}` : `${GRAPH}/${path}?${fields}`, {
    method,
    body: method === "POST" ? fields : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
  });
  const body: unknown = await response.json();
  const failure = z.object({ error: z.object({ code: z.number() }) }).safeParse(body);
  if (failure.success) throw new GraphError(failure.data.error.code);
  if (!response.ok) throw new Error(`Meta answered ${response.status}.`);
  return schema.parse(body);
}

/** A call made with a token. The proof shows Meta that it comes from our server. */
export function call<T>(
  schema: z.ZodType<T>,
  method: "GET" | "POST" | "DELETE",
  path: string,
  token: string,
  params: Record<string, string> = {},
  timeout?: number,
) {
  const proof = createHmac("sha256", app().secret).update(token).digest("hex");
  return send(schema, method, path, { ...params, access_token: token, appsecret_proof: proof }, timeout);
}

export function loginUrl(state: string): string {
  const { id, redirectUri } = app();
  const config = process.env.META_CONFIG_ID;
  const params = new URLSearchParams({
    client_id: id,
    redirect_uri: redirectUri,
    response_type: "code",
    state,
    // "Facebook Login for Business" keeps the permission list in Meta's dashboard.
    ...(config ? { config_id: config } : { scope: [...PERMISSIONS, ...ANALYTICS_PERMISSIONS].join(",") }),
  });
  return `https://www.facebook.com/${VERSION}/dialog/oauth?${params}`;
}

const Token = z.object({ access_token: z.string().min(1) });

/** Swaps the one-time code for a token that lasts about 60 days. */
export async function exchangeCode(code: string): Promise<string> {
  const { id, secret, redirectUri } = app();
  const client = { client_id: id, client_secret: secret };
  const short = await send(Token, "GET", "oauth/access_token", { ...client, redirect_uri: redirectUri, code });
  const long = await send(Token, "GET", "oauth/access_token", {
    ...client,
    grant_type: "fb_exchange_token",
    fb_exchange_token: short.access_token,
  });
  return long.access_token;
}

const Seconds = z.number().optional();
const Inspection = z.object({
  data: z.object({
    is_valid: z.boolean(),
    app_id: z.string().optional(),
    user_id: z.string().optional(),
    scopes: z.array(z.string()).default([]),
    expires_at: Seconds,
    data_access_expires_at: Seconds,
  }),
});

export type TokenInfo = { valid: boolean; userId: string | null; missing: string[]; analyticsMissing: string[]; expiresAt: Date | null };

/** Asks Meta about a token. One made for another app counts as invalid. */
export async function inspectToken(token: string): Promise<TokenInfo> {
  const { id, token: appToken } = app();
  const { data } = await call(Inspection, "GET", "debug_token", appToken, { input_token: token });
  // Meta uses 0 for "never".
  const ends = [data.expires_at, data.data_access_expires_at].filter((s): s is number => Boolean(s));
  return {
    valid: data.is_valid && data.app_id === id,
    userId: data.user_id ?? null,
    missing: PERMISSIONS.filter((p) => !data.scopes.includes(p)),
    analyticsMissing: ANALYTICS_PERMISSIONS.filter((p) => !data.scopes.includes(p)),
    expiresAt: ends.length ? new Date(Math.min(...ends) * 1000) : null,
  };
}

const Pages = z.object({
  data: z.array(z.object({ id: z.string().regex(/^\d+$/), name: z.string(), tasks: z.array(z.string()).default([]), access_token: z.string().optional() })),
});

/** Pages the person may post to. Tokens are asked for only when one is chosen. */
export async function listPages(userToken: string, { withTokens = false } = {}) {
  const fields = `id,name,tasks${withTokens ? ",access_token" : ""}`;
  const { data } = await call(Pages, "GET", "me/accounts", userToken, { fields, limit: "100" });
  return data.filter((p) => p.tasks.includes("CREATE_CONTENT")).map(({ id, name, access_token: token }) => ({ id, name, token }));
}

/** Withdraws everything the person allowed this app to do. */
export async function revoke(userId: string): Promise<void> {
  await call(z.unknown(), "DELETE", `${encodeURIComponent(userId)}/permissions`, app().token);
}

/** Deletes a post the app published. Throws GraphError when Meta refused, including when it is already gone. */
export async function deletePost(page: { token: string }, postId: string, timeout: number): Promise<void> {
  await call(z.unknown(), "DELETE", encodeURIComponent(postId), page.token, {}, timeout);
}

const Posted = z.object({ id: z.string().min(1), post_id: z.string().min(1).optional() });

/**
 * Publishes one post on the Page, now or, with `at`, at that moment. Returns
 * the post ID. Throws GraphError when Meta refused, and any other error when
 * the answer was lost.
 */
export async function publishPost(
  page: { pageId: string; token: string },
  post: { message: string; imageUrl: string | null },
  timeout: number,
  at?: Date,
): Promise<string> {
  const target = encodeURIComponent(page.pageId);
  // Facebook publishes a scheduled post itself, at that second.
  const later: Record<string, string> = at ? { published: "false", scheduled_publish_time: String(Math.floor(at.getTime() / 1000)) } : {};
  if (post.imageUrl) {
    const result = await call(Posted, "POST", `${target}/photos`, page.token, { url: post.imageUrl, caption: post.message, ...later }, timeout);
    // A scheduled photo comes back without post_id. Its post's ID is the Page's ID and the photo's (tested 2026-12-18).
    return result.post_id ?? `${page.pageId}_${result.id}`;
  }
  return (await call(Posted, "POST", `${target}/feed`, page.token, { message: post.message, ...later }, timeout)).id;
}

/** Moves a scheduled post to another moment. */
export async function reschedulePost(page: { token: string }, postId: string, at: Date, timeout: number): Promise<void> {
  await call(z.unknown(), "POST", encodeURIComponent(postId), page.token, { scheduled_publish_time: String(Math.floor(at.getTime() / 1000)) }, timeout);
}

const PostState = z.object({ is_published: z.boolean(), scheduled_publish_time: z.number().optional() });

/** Whether Facebook has published a scheduled post yet, and when it means to. */
export async function readPost(page: { token: string }, postId: string, timeout: number) {
  const state = await call(PostState, "GET", encodeURIComponent(postId), page.token, { fields: "is_published,scheduled_publish_time" }, timeout);
  return {
    isPublished: state.is_published,
    scheduledFor: state.scheduled_publish_time ? new Date(state.scheduled_publish_time * 1000) : null,
  };
}

const Scheduled = z.object({
  data: z.array(z.object({ id: z.string(), message: z.string().optional(), scheduled_publish_time: z.number().optional() })),
});

/** The Page's scheduled posts, to find one whose answer was lost. */
export async function listScheduled(page: { pageId: string; token: string }, timeout: number) {
  const { data } = await call(Scheduled, "GET", `${encodeURIComponent(page.pageId)}/scheduled_posts`, page.token, { fields: "id,message,scheduled_publish_time", limit: "100" }, timeout);
  return data.map((p) => ({ id: p.id, message: p.message ?? "", at: p.scheduled_publish_time ? new Date(p.scheduled_publish_time * 1000) : null }));
}

/** Creates an empty Reel on the Page. Returns its video ID. */
export async function startReel(page: { pageId: string; token: string }, timeout: number): Promise<string> {
  const Started = z.object({ video_id: z.string().min(1) });
  return (await call(Started, "POST", `${encodeURIComponent(page.pageId)}/video_reels`, page.token, { upload_phase: "start" }, timeout)).video_id;
}

/**
 * Asks Facebook to fetch the video from its link. Facebook goes on fetching
 * when we stop waiting (tested 2026-12-18), so a timeout here is not a failure:
 * readReel tells when the file has arrived.
 */
export async function uploadReel(page: { token: string }, videoId: string, fileUrl: string, timeout: number): Promise<void> {
  const response = await fetch(`https://rupload.facebook.com/video-upload/${VERSION}/${encodeURIComponent(videoId)}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${page.token}`, file_url: fileUrl },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
  });
  const body: unknown = await response.json().catch(() => null);
  const failure = z.object({ error: z.object({ code: z.number() }) }).safeParse(body);
  if (failure.success) throw new GraphError(failure.data.error.code);
  if (!response.ok) throw new Error(`Meta answered ${response.status}.`);
}

/** Asks Facebook to publish the Reel once processed, now or at `at`. */
export async function finishReel(
  page: { pageId: string; token: string },
  videoId: string,
  { description, at }: { description: string; at: Date | null },
  timeout: number,
): Promise<void> {
  const when: Record<string, string> = at
    ? { video_state: "SCHEDULED", scheduled_publish_time: String(Math.floor(at.getTime() / 1000)) }
    : { video_state: "PUBLISHED" };
  await call(z.unknown(), "POST", `${encodeURIComponent(page.pageId)}/video_reels`, page.token, { upload_phase: "finish", video_id: videoId, description, ...when }, timeout);
}

const Phase = z.object({ status: z.string() }).partial().optional();
const ReelStatus = z.object({
  status: z.object({
    video_status: z.string(),
    uploading_phase: Phase,
    processing_phase: Phase,
    publishing_phase: z.object({ status: z.string().optional(), publish_status: z.string().optional() }).optional(),
  }),
  scheduled_publish_time: z.string().optional(),
});

export type ReelState = {
  uploaded: boolean;
  processed: boolean;
  failed: boolean;
  /** Set once Facebook has acted on the finish step. */
  outcome: "published" | "scheduled" | "draft" | null;
  scheduledFor: Date | null;
};

/**
 * Where a Reel is on Facebook (the answers were seen live on 2026-12-18). Only
 * the publishing step is trusted for the outcome: before the finish step,
 * Facebook reports `published: true` for a Reel that isn't published.
 */
export async function readReel(page: { token: string }, videoId: string, timeout: number): Promise<ReelState> {
  const r = await call(ReelStatus, "GET", encodeURIComponent(videoId), page.token, { fields: "status,scheduled_publish_time" }, timeout);
  const { status } = r;
  const done = status.publishing_phase?.status === "complete" ? status.publishing_phase.publish_status : undefined;
  return {
    uploaded: status.uploading_phase?.status === "complete",
    processed: status.processing_phase?.status === "complete",
    failed: status.video_status === "error" || [status.uploading_phase, status.processing_phase, status.publishing_phase].some((p) => p?.status === "error"),
    outcome: done === "published" || done === "scheduled" || done === "draft" ? done : null,
    scheduledFor: r.scheduled_publish_time ? new Date(r.scheduled_publish_time) : null,
  };
}

export type Numbers = { reach: number | null; views: number | null; reactions: number | null; comments: number | null; shares: number | null };

const Count = z.object({ summary: z.object({ total_count: z.number() }) }).optional();
const PostCounts = z.object({ reactions: Count, comments: Count, shares: z.object({ count: z.number() }).optional() });
const Insights = z.object({
  data: z.array(z.object({ name: z.string(), values: z.array(z.object({ value: z.union([z.number(), z.record(z.string(), z.number())]) })) })),
});

/** A number Facebook reported, or null. A breakdown (such as reactions by type) is added up. */
function insight(data: z.infer<typeof Insights>["data"], name: string): number | null {
  const value = data.find((m) => m.name === name)?.values.at(-1)?.value;
  if (value === undefined) return null;
  return typeof value === "number" ? value : Object.values(value).reduce((a, b) => a + b, 0);
}

/** Asks one of two requests; a refusal of one leaves its numbers unknown instead of failing all. */
async function either<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof GraphError && !error.tokenRefused) return null;
    throw error;
  }
}

/** Numbers for a post or a Reel. Unknown numbers are null, never 0. */
export async function readNumbers(page: { token: string }, target: { postId: string; reel: boolean }, timeout: number): Promise<Numbers> {
  const id = encodeURIComponent(target.postId);
  const [counts, insights] = await Promise.all([
    either(call(PostCounts, "GET", id, page.token, { fields: "reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)" + (target.reel ? "" : ",shares") }, timeout)),
    either(
      target.reel
        ? call(Insights, "GET", `${id}/video_insights`, page.token, { metric: REEL_METRICS.join(",") }, timeout)
        : call(Insights, "GET", `${id}/insights`, page.token, { metric: POST_METRICS.join(",") }, timeout),
    ),
  ]);
  const data = insights?.data ?? [];
  return {
    reach: insight(data, target.reel ? "post_impressions_unique" : "post_total_media_view_unique"),
    views: insight(data, target.reel ? "blue_reels_play_count" : "post_media_view"),
    reactions: counts?.reactions?.summary.total_count ?? insight(data, "post_reactions_by_type_total"),
    comments: counts?.comments?.summary.total_count ?? null,
    shares: target.reel ? null : (counts?.shares?.count ?? (counts ? 0 : null)),
  };
}

/** Checked against the Page on 2026-12-18. TODO confirm with real numbers after reconnecting. */
const POST_METRICS = ["post_media_view", "post_total_media_view_unique", "post_reactions_by_type_total"];
const REEL_METRICS = ["blue_reels_play_count", "post_impressions_unique"];
