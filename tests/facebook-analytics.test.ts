import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listPublished } from "@/server/content/queries";
import * as fb from "@/server/facebook/connection";
import { refreshAnalytics } from "@/server/facebook/analytics";
import { fakeMeta, SETTINGS } from "./fake-meta";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
let meta: ReturnType<typeof fakeMeta>;
const now = new Date("2026-12-18T09:00:00Z");
const at = (ms: number) => () => new Date(now.getTime() + ms);
const HOUR = 3_600_000;

beforeAll(async () => {
  t = await createTestDb();
  await t.prisma.admin.create({ data: { email: "a@example.com", passwordHash: "x" } });
});
afterAll(() => t.close());
beforeEach(async () => {
  for (const [name, value] of Object.entries(SETTINGS)) vi.stubEnv(name, value);
  meta = fakeMeta();
  meta.scopes = [...meta.scopes, "read_insights", "pages_read_user_content"];
  vi.stubGlobal("fetch", meta.fetch);
  await t.prisma.$transaction([t.prisma.publishedPost.deleteMany(), t.prisma.content.deleteMany(), t.prisma.facebookConnection.deleteMany()]);
  expect(await fb.finishLogin(t.prisma, "good-code", now)).toBeNull();
  expect(await fb.choosePage(t.prisma, "900", now)).toBeNull();
});
afterEach(() => void (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

async function published(externalId: string, format: "POST" | "REEL" = "POST", removed = false) {
  const c = await t.prisma.content.create({
    data: { title: externalId, category: "LOGIC", type: "RIDDLE", format, question: "q", answer: "a", caption: "c", hashtags: "", status: removed ? "APPROVED" : "PUBLISHED" },
  });
  await t.prisma.publishedPost.create({ data: { contentId: c.id, network: "FACEBOOK", externalId, url: `https://www.facebook.com/${externalId}`, publishedAt: now, removedAt: removed ? now : null } });
}
const refresh = (ms = 0, force = false) => refreshAnalytics(t.prisma, { now: at(ms), timeout: 50, force });
const metricsOf = async (title: string) => (await listPublished(t.prisma)).find((p) => p.title === title)?.metrics;

describe("analytics from Facebook", () => {
  it("stores each post's and Reel's numbers", async () => {
    await published("900_1");
    // A Reel is stored by its video's ID; its numbers come from its post.
    meta.reels.push({ id: "reel7", uploaded: true, processed: true, finish: { video_state: "PUBLISHED" } });
    await published("reel7", "REEL");
    expect(await refresh()).toEqual({ updated: 2, stale: 0 });
    expect(await metricsOf("900_1")).toEqual({ reach: 250, views: 400, reactions: 12, comments: 3, shares: 2 });
    expect(await metricsOf("reel7")).toEqual({ reach: 250, views: 400, reactions: 12, comments: 3, shares: 2 });
    expect(meta.calls.some((c) => c.path === "900_7/insights")).toBe(true);
  });

  it("leaves a Reel's numbers unknown when Facebook gives no post for it", async () => {
    meta.reels.push({ id: "reel8", uploaded: true, processed: true });
    await published("reel8", "REEL");
    await refresh();
    expect(await metricsOf("reel8")).toEqual({ reach: null, views: null, reactions: null, comments: null, shares: null });
  });

  it("keeps a number Facebook doesn't give as unknown, never 0", async () => {
    await published("900_1");
    meta.numbers = { reactions: 5, shares: 0 };
    await refresh();
    expect(await metricsOf("900_1")).toEqual({ reach: null, views: null, reactions: 5, comments: null, shares: 0 });
  });

  it("leaves numbers unknown when Facebook refuses them", async () => {
    await published("900_1");
    meta.readError = 100;
    await refresh();
    expect(await metricsOf("900_1")).toEqual({ reach: null, views: null, reactions: null, comments: null, shares: null });
  });

  it("asks about a post at most once an hour, and keeps one row a day", async () => {
    await published("900_1");
    await refresh();
    const calls = meta.calls.length;
    expect(await refresh(30 * 60_000)).toEqual({ updated: 0, stale: 0 });
    expect(meta.calls.length).toBe(calls);
    meta.numbers = { ...meta.numbers, reactions: 20 };
    expect(await refresh(2 * HOUR)).toEqual({ updated: 1, stale: 0 });
    expect((await metricsOf("900_1"))?.reactions).toBe(20);
    expect(await t.prisma.postAnalytics.count()).toBe(1);
    await refresh(26 * HOUR);
    expect(await t.prisma.postAnalytics.count()).toBe(2);
  });

  it("skips posts removed from Facebook", async () => {
    await published("900_1", "POST", true);
    expect(await refresh()).toEqual({ updated: 0, stale: 0 });
  });

  it("says when permissions are missing, without asking about any post", async () => {
    await published("900_1");
    meta.scopes = meta.scopes.filter((s) => s !== "read_insights");
    expect(await refresh()).toEqual({ missingPermissions: ["read_insights"] });
    expect(meta.calls.some((c) => c.path.startsWith("900_1"))).toBe(false);
  });

  it("asks about a few posts at a time, newest first", async () => {
    for (let i = 1; i <= 7; i++) await published(`900_${i}`);
    expect(await refresh()).toEqual({ updated: 5, stale: 2 });
    expect(await refresh()).toEqual({ updated: 2, stale: 0 });
  });
});
