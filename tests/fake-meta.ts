import { createHmac } from "node:crypto";

export const SECRET = "app-secret-value";
export const USER_TOKEN = "EAA-long-user-token";
export const PAGE_TOKEN = "EAA-page-token";
export const SETTINGS = {
  META_APP_ID: "111",
  META_APP_SECRET: SECRET,
  META_REDIRECT_URI: "https://example.com/api/integrations/facebook/callback",
  META_CONFIG_ID: "",
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
};

type Call = { method: string; path: string; params: Record<string, string> };

/** Behaves like the parts of the Graph API that the app uses. Change the fields to simulate trouble. */
export function fakeMeta() {
  const meta = {
    calls: [] as Call[],
    down: false,
    /** Never answers, until the caller gives up. */
    hang: false,
    /** Meta's error number for the next post, if any. */
    postError: 0,
    deleteError: 0,
    deleted: [] as string[],
    /** For reading and moving posts. */
    readError: 0,
    /** Scheduled posts that Facebook has since published. */
    live: [] as string[],
    posts: [] as Record<string, string>[],
    /** Reels, as Facebook holds them. */
    reels: [] as { id: string; fileUrl?: string; uploaded: boolean; processed: boolean; finish?: Record<string, string>; deleted?: boolean }[],
    /** Facebook takes its time: the test says when the file has arrived and is processed. */
    reelSlow: false,
    /** The upload request never answers, though Facebook does fetch the file. */
    uploadHang: false,
    uploadError: 0,
    finishError: 0,
    reelFailed: false,
    /** What Facebook reports for every post. A missing key is a number Facebook doesn't give. */
    numbers: { reactions: 12, comments: 3, shares: 2, views: 400, reach: 250 } as Partial<Record<"reactions" | "comments" | "shares" | "views" | "reach", number>>,
    scopes: ["pages_show_list", "pages_read_engagement", "pages_manage_posts"],
    valid: true,
    tokenApp: "111",
    expiresAt: 0,
    dataAccessExpiresAt: 0,
    pages: [
      { id: "900", name: "TheAhaSpot", tasks: ["CREATE_CONTENT", "MANAGE"], access_token: PAGE_TOKEN },
      { id: "901", name: "Read only", tasks: ["ANALYZE"], access_token: "other" },
    ],
    fetch: async (input: string, init: RequestInit = {}): Promise<Response> => {
      const url = new URL(input);
      if (url.hostname === "rupload.facebook.com") {
        const reel = meta.reels.find((r) => url.pathname.endsWith(`/${r.id}`));
        const headers = new Headers(init.headers);
        const fail = (code: number, status = 400) => Response.json({ error: { message: "Refused", code } }, { status });
        meta.calls.push({ method: "POST", path: url.pathname, params: { file_url: headers.get("file_url") ?? "" } } as Call);
        if (headers.get("authorization") !== `OAuth ${PAGE_TOKEN}`) return fail(190);
        if (!reel) return fail(100);
        if (meta.uploadError) return fail(meta.uploadError, 400);
        reel.fileUrl = headers.get("file_url") ?? undefined;
        reel.uploaded = !meta.reelSlow;
        if (meta.uploadHang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        return Response.json({ success: true });
      }
      const params = Object.fromEntries(init.body ? new URLSearchParams(String(init.body)) : url.searchParams);
      const path = url.pathname.replace(/^\/v[\d.]+\//, "");
      meta.calls.push({ method: init.method ?? "GET", path, params });
      if (meta.down) throw new TypeError("fetch failed");
      const fail = (code: number, status = 400) => Response.json({ error: { message: `Refused ${params.access_token}`, code } }, { status });
      if (path !== "oauth/access_token") {
        const proof = createHmac("sha256", SECRET).update(params.access_token ?? "").digest("hex");
        if (params.appsecret_proof !== proof) return fail(100);
      }
      if (path === "oauth/access_token") {
        if (params.client_secret !== SECRET) return fail(1);
        if (params.grant_type) return params.fb_exchange_token === "short" ? Response.json({ access_token: USER_TOKEN }) : fail(190);
        return params.code === "good-code" && params.redirect_uri === SETTINGS.META_REDIRECT_URI ? Response.json({ access_token: "short" }) : fail(100);
      }
      if (path === "debug_token")
        return Response.json({
          data: { is_valid: meta.valid, app_id: meta.tokenApp, user_id: "555", scopes: meta.scopes, expires_at: meta.expiresAt, data_access_expires_at: meta.dataAccessExpiresAt },
        });
      if (path === "me/accounts") {
        const withToken = params.fields.includes("access_token");
        return Response.json({ data: meta.pages.map(({ access_token, ...page }) => (withToken ? { ...page, access_token } : page)) });
      }
      if (init.method === "POST" && (path === "900/photos" || path === "900/feed")) {
        if (params.access_token !== PAGE_TOKEN) return fail(190);
        if (meta.hang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        if (meta.postError) return fail(meta.postError, meta.postError <= 2 ? 500 : 400);
        meta.posts.push({ path, ...params });
        const n = meta.posts.length;
        // Like the real Page (2026-12-18): a scheduled photo comes back with only its own ID.
        if (path === "900/photos") return Response.json(params.published === "false" ? { id: `${n}` } : { id: `photo${n}`, post_id: `900_${n}` });
        return Response.json({ id: `900_${n}` });
      }
      const post = (id: string) => (/^900_\d+$/.test(id) && !meta.deleted.includes(id) ? meta.posts[Number(id.split("_")[1]) - 1] : undefined);
      if (init.method === "GET" && path === "900/scheduled_posts") {
        if (meta.hang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        if (meta.readError) return fail(meta.readError, meta.readError <= 2 ? 500 : 400);
        const data = meta.posts
          .map((p, i) => ({ p, id: `900_${i + 1}` }))
          .filter(({ p, id }) => p.published === "false" && !meta.deleted.includes(id) && !meta.live.includes(id))
          .map(({ p, id }) => ({ id, message: p.message ?? p.caption, scheduled_publish_time: Number(p.scheduled_publish_time) }));
        return Response.json({ data });
      }
      const numbersOf = path.match(/^(900_\d+|reel\d+)(\/(insights|video_insights))?$/);
      if (init.method === "GET" && numbersOf && (numbersOf[2] || params.fields?.startsWith("reactions"))) {
        if (params.access_token !== PAGE_TOKEN) return fail(190);
        if (meta.hang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        if (meta.readError) return fail(meta.readError, 400);
        const n = meta.numbers;
        if (!numbersOf[2]) {
          // Like Facebook, no shares field when nothing was shared.
          return Response.json({
            ...(n.reactions !== undefined && { reactions: { data: [], summary: { total_count: n.reactions } } }),
            ...(n.comments !== undefined && { comments: { data: [], summary: { total_count: n.comments } } }),
            ...(n.shares && { shares: { count: n.shares } }),
          });
        }
        const names = { views: "post_media_view", reach: "post_total_media_view_unique" };
        // Like the real Page, the same name also comes for one day, before the lifetime number.
        const data = Object.entries(names).flatMap(([k, name]) => {
          const v = n[k as "views" | "reach"];
          return v === undefined ? [] : [{ name, period: "day", values: [{ value: 0 }] }, { name, period: "lifetime", values: [{ value: v }] }];
        });
        return Response.json({ data });
      }
      if ((init.method === "GET" || init.method === "POST") && /^900_\d+$/.test(path)) {
        if (params.access_token !== PAGE_TOKEN) return fail(190);
        if (meta.hang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        if (meta.readError) return fail(meta.readError, meta.readError <= 2 ? 500 : 400);
        const found = post(path);
        // Reading a deleted post gives 10, as the real Page did.
        if (!found) return fail(10);
        if (init.method === "POST") {
          found.scheduled_publish_time = params.scheduled_publish_time;
          return Response.json({ success: true });
        }
        const isPublished = found.published !== "false" || meta.live.includes(path);
        return Response.json({ id: path, is_published: isPublished, ...(found.scheduled_publish_time && { scheduled_publish_time: Number(found.scheduled_publish_time) }) });
      }
      if (init.method === "DELETE" && path === "555/permissions") return Response.json({ success: true });
      if (init.method === "DELETE" && /^900_\d+$/.test(path)) {
        if (params.access_token !== PAGE_TOKEN) return fail(190);
        if (meta.hang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        if (meta.deleteError) return fail(meta.deleteError, meta.deleteError <= 2 ? 500 : 400);
        const exists = Number(path.split("_")[1]) <= meta.posts.length && !meta.deleted.includes(path);
        if (!exists) return fail(100);
        meta.deleted.push(path);
        return Response.json({ success: true });
      }
      if (init.method === "POST" && path === "900/video_reels") {
        if (params.access_token !== PAGE_TOKEN) return fail(190);
        if (meta.hang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        if (params.upload_phase === "start") {
          if (meta.postError) return fail(meta.postError, meta.postError <= 2 ? 500 : 400);
          const id = `reel${meta.reels.length + 1}`;
          meta.reels.push({ id, uploaded: false, processed: false });
          return Response.json({ video_id: id, upload_url: `https://rupload.facebook.com/video-upload/v27.0/${id}` });
        }
        const reel = meta.reels.find((r) => r.id === params.video_id && !r.deleted);
        if (!reel || !reel.uploaded) return fail(100);
        if (meta.finishError) return fail(meta.finishError, meta.finishError <= 2 ? 500 : 400);
        reel.finish = params;
        if (!meta.reelSlow) reel.processed = true;
        return Response.json({ success: true, message: "Video is Processing.", post_id: `9${reel.id.slice(4)}` });
      }
      const reel = meta.reels.find((r) => r.id === path);
      if (reel) {
        if (params.access_token !== PAGE_TOKEN) return fail(190);
        if (meta.hang)
          return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        if (reel.deleted) return fail(100);
        if (init.method === "DELETE") {
          if (meta.deleteError) return fail(meta.deleteError, 400);
          reel.deleted = true;
          return Response.json({ success: true });
        }
        if (meta.readError) return fail(meta.readError, meta.readError <= 2 ? 500 : 400);
        if (init.method === "POST") {
          if (reel.finish) reel.finish.scheduled_publish_time = params.scheduled_publish_time;
          return Response.json({ success: true });
        }
        // Unless Facebook is slow, it has the file and processes it by the next look.
        if (!meta.reelSlow && reel.fileUrl) {
          reel.uploaded = true;
          if (reel.finish) reel.processed = true;
        }
        // Answers shaped like the real ones seen on 2026-12-18.
        const done = reel.processed && reel.finish;
        const scheduledAt = reel.finish?.scheduled_publish_time;
        const isPublished = Boolean(done && (reel.finish!.video_state === "PUBLISHED" || meta.live.includes(reel.id)));
        if (params.fields === "post_id") return Response.json({ id: reel.id, ...(reel.finish && { post_id: `${reel.id.slice(4)}` }) });
        return Response.json({
          id: reel.id,
          status: {
            video_status: meta.reelFailed ? "error" : reel.processed ? "ready" : "processing",
            uploading_phase: { status: reel.uploaded ? "complete" : "in_progress" },
            processing_phase: { status: reel.processed ? "complete" : reel.uploaded ? "in_progress" : "not_started" },
            publishing_phase: done
              ? { status: "complete", publish_status: isPublished ? "published" : reel.finish!.video_state.toLowerCase() }
              : { status: "not_started" },
          },
          // Like the real Page: true before the finish step, though nothing is published.
          published: isPublished || !reel.finish,
          ...(scheduledAt && { scheduled_publish_time: new Date(Number(scheduledAt) * 1000).toISOString().replace(/\.\d+Z$/, "+0000") }),
        });
      }
      return fail(100);
    },
  };
  return meta;
}
