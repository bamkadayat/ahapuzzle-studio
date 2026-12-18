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
    ...(config ? { config_id: config } : { scope: PERMISSIONS.join(",") }),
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

export type TokenInfo = { valid: boolean; userId: string | null; missing: string[]; expiresAt: Date | null };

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
