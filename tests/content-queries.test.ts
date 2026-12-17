import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { monthRange } from "@/lib/dates";
import * as q from "@/server/content/queries";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
const queries: { sql: string; params: string }[] = [];
const OSLO = "Europe/Oslo";
const at = (iso: string) => new Date(iso);

beforeAll(async () => {
  t = await createTestDb({ onQuery: (sql, params) => queries.push({ sql, params }) });
  // Every item has the same date, so paging depends on the tie-breaker.
  await t.prisma.content.createMany({
    data: Array.from({ length: 45 }, (_, i) => ({
      id: `c${i}`,
      title: `Puzzle ${i}`,
      question: i === 7 ? "Which planet is the largest?" : "",
      hashtags: i === 8 ? "#Space" : "",
      category: i % 2 ? ("QUIZ" as const) : ("LOGIC" as const),
      type: "RIDDLE" as const,
      status: i < 3 ? ("READY_FOR_REVIEW" as const) : ("DRAFT" as const),
      updatedAt: at("2026-12-01T12:00:00Z"),
    })),
  });
  const post = { network: "FACEBOOK", timeZone: OSLO, caption: "" };
  await t.prisma.scheduledPost.createMany({
    data: [
      { ...post, id: "nov", contentId: "c10", idempotencyKey: "1", scheduledAt: at("2026-11-30T22:59:00Z") },
      { ...post, id: "first", contentId: "c11", idempotencyKey: "2", scheduledAt: at("2026-11-30T23:00:00Z") },
      { ...post, id: "cancelled", contentId: "c12", idempotencyKey: "3", scheduledAt: at("2026-12-10T10:00:00Z"), state: "CANCELLED" },
      { ...post, id: "jan", contentId: "c13", idempotencyKey: "4", scheduledAt: at("2026-12-31T23:00:00Z") },
    ],
  });
  await t.prisma.publishedPost.create({
    data: {
      id: "pub", contentId: "c14", network: "FACEBOOK", publishedAt: at("2026-12-05T10:00:00Z"),
      analytics: { create: [
        { recordedAt: at("2026-12-06T10:00:00Z"), reach: 10 },
        { recordedAt: at("2026-12-07T10:00:00Z"), reach: 20, shares: 0 },
      ] },
    },
  });
  await t.prisma.publishedPost.create({ data: { id: "pub2", contentId: "c15", network: "FACEBOOK", publishedAt: at("2026-12-04T10:00:00Z") } });
});
afterAll(() => t.close());

describe("content library", () => {
  it("shows every item exactly once across the pages", async () => {
    const pages = await Promise.all([1, 2, 3].map((p) => q.listContent(t.prisma, {}, p)));
    expect(pages.map((p) => p.items.length)).toEqual([20, 20, 5]);
    expect(pages[0]).toMatchObject({ total: 45, pages: 3 });
    expect(new Set(pages.flatMap((p) => p.items.map((i) => i.id))).size).toBe(45);
    expect((await q.listContent(t.prisma, {}, 4)).items).toEqual([]);
  });

  it("searches title, question and hashtags, and combines filters", async () => {
    const ids = async (f: q.ContentFilter) => (await q.listContent(t.prisma, f)).items.map((i) => i.id);
    expect(await ids({ q: " largest " })).toEqual(["c7"]);
    expect(await ids({ q: "#space" })).toEqual(["c8"]);
    expect(await ids({ q: "Puzzle 44" })).toEqual(["c44"]);
    expect((await ids({ status: "READY_FOR_REVIEW", category: "LOGIC" })).sort()).toEqual(["c0", "c2"]);
    expect(await ids({ q: "largest", category: "LOGIC" })).toEqual([]);
  });

  it("treats hostile search text as plain data", async () => {
    for (const attack of [`' OR '1'='1`, `%' OR 1=1 --`, `"; DROP TABLE "Content"; --`, `') UNION SELECT 1 --`]) {
      queries.length = 0;
      expect((await q.listContent(t.prisma, { q: attack })).total).toBe(0);
      expect(await q.getContent(t.prisma, attack)).toBeNull();
      expect(queries.filter((x) => x.sql.includes(attack))).toEqual([]);
    }
    expect(await t.prisma.content.count()).toBe(45);
  });

  it("uses a fixed number of queries and leaves out the long text", async () => {
    queries.length = 0;
    await q.listContent(t.prisma, {});
    // The items, their total, and (in two steps) their images.
    expect(queries.length).toBeLessThanOrEqual(4);
    expect(queries.some((x) => x.sql.includes("explanation"))).toBe(false);
  });

  it("finds filtered and recent items through an index", async () => {
    queries.length = 0;
    await q.listContent(t.prisma, { status: "DRAFT" });
    await q.listContent(t.prisma, { category: "QUIZ" });
    await q.listRecent(t.prisma, 5);
    await q.listForReview(t.prisma);
    await q.listActivity(t.prisma, 5);
    await q.listActivityPage(t.prisma, 2);
    await q.listContentActivity(t.prisma, "c1");
    await q.listUpcoming(t.prisma, 5);
    await q.listEvents(t.prisma, monthRange("2026-12", OSLO));
    await q.listPublished(t.prisma);
    await q.getContent(t.prisma, "c1");
    expect(queries.length).toBeGreaterThan(9);
    for (const { sql } of queries) {
      const args = Array.from({ length: (sql.match(/\?/g) ?? []).length }, () => 1);
      const plan = (await t.raw.execute({ sql: `EXPLAIN QUERY PLAN ${sql}`, args })).rows.map((r) => String(r.detail));
      // Reading an index in order and stopping at the limit is fine. Reading a table without one isn't.
      // "sub" is the filtered result being counted, not a table.
      for (const step of plan) if (/^SCAN (?!CONSTANT|sub$)/.test(step)) expect(step, sql).toContain("USING");
    }
  });
});

describe("dashboard, calendar and analytics", () => {
  it("counts by status and category", async () => {
    expect(await q.countContent(t.prisma)).toEqual({
      byStatus: { READY_FOR_REVIEW: 3, DRAFT: 42 },
      byCategory: { LOGIC: 23, QUIZ: 22 },
    });
  });

  it("puts each post in the right month in Oslo and hides cancelled ones", async () => {
    const events = await q.listEvents(t.prisma, monthRange("2026-12", OSLO));
    expect(events.map((e) => e.id)).toEqual(["first", "pub2", "pub"]);
    expect((await q.listUpcoming(t.prisma, 5)).map((e) => e.id)).toEqual(["nov", "first", "jan"]);
  });

  it("uses the newest metrics and keeps missing apart from zero", async () => {
    const [newest, older] = await q.listPublished(t.prisma);
    expect(newest.metrics).toMatchObject({ reach: 20, shares: 0, views: null });
    expect(older.metrics).toBeNull();
  });
});
