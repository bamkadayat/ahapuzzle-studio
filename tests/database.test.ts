import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CATEGORIES, DIFFICULTIES, PUZZLE_TYPES, STATUSES } from "@/lib/domain";
import { migrate } from "@/scripts/migrate.mjs";
import * as enums from "@/server/generated/prisma/enums";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => void (t = await createTestDb()));
afterAll(() => t.close());

const content = (title = "Test") =>
  t.prisma.content.create({ data: { title, category: "LOGIC", type: "RIDDLE", status: "APPROVED" } });
const schedule = (contentId: string, idempotencyKey: string, network = "facebook") =>
  t.prisma.scheduledPost.create({
    data: { contentId, network, idempotencyKey, scheduledAt: new Date(), timeZone: "UTC", caption: "Hi" },
  });

describe("schema", () => {
  it("uses the same values as the interface", () => {
    expect(Object.values(enums.ContentStatus)).toEqual([...STATUSES]);
    expect(Object.values(enums.Category)).toEqual([...CATEGORIES]);
    expect(Object.values(enums.PuzzleType)).toEqual([...PUZZLE_TYPES]);
    expect(Object.values(enums.Difficulty)).toEqual([...DIFFICULTIES]);
  });

  it("allows only one administrator", async () => {
    await t.prisma.admin.create({ data: { email: "a@example.com", passwordHash: "x" } });
    await expect(t.prisma.admin.create({ data: { email: "b@example.com", passwordHash: "x" } })).rejects.toThrow();
    await expect(
      t.raw.execute(`INSERT INTO "Admin" ("id","email","passwordHash","updatedAt") VALUES (2,'c@example.com','x','2026-01-01')`),
    ).rejects.toThrow(/CHECK/);
    expect(await t.prisma.admin.count()).toBe(1);
  });

  it("blocks duplicate submissions and a second active schedule", async () => {
    const { id } = await content();
    const first = await schedule(id, "key-1");
    await expect(schedule(id, "key-1", "instagram")).rejects.toThrow();
    await expect(schedule(id, "key-2")).rejects.toThrow();
    await schedule(id, "key-3", "instagram");
    await t.prisma.scheduledPost.update({ where: { id: first.id }, data: { state: "CANCELLED" } });
    await schedule(id, "key-4");
  });

  it("keeps an image that is in use", async () => {
    const { id } = await content();
    const image = await t.prisma.mediaAsset.create({
      data: { storageKey: "k", url: "https://example.com/k", fileName: "k.png", fileType: "image/png", width: 1, height: 1, sizeBytes: 1 },
    });
    await t.prisma.contentMedia.create({ data: { contentId: id, mediaId: image.id } });
    await expect(t.prisma.mediaAsset.delete({ where: { id: image.id } })).rejects.toThrow();
    await t.prisma.content.delete({ where: { id } });
    await t.prisma.mediaAsset.delete({ where: { id: image.id } });
  });

  it("keeps activity after its content is deleted, and refuses to delete published content", async () => {
    const draft = await content("Gone");
    const log = await t.prisma.activityLog.create({ data: { action: "CREATED", contentId: draft.id, contentTitle: "Gone" } });
    await t.prisma.content.delete({ where: { id: draft.id } });
    expect(await t.prisma.activityLog.findUnique({ where: { id: log.id } })).toMatchObject({ contentId: null, contentTitle: "Gone" });

    const live = await content("Live");
    await t.prisma.publishedPost.create({ data: { contentId: live.id, network: "facebook", publishedAt: new Date() } });
    await expect(t.prisma.content.delete({ where: { id: live.id } })).rejects.toThrow();
  });

  it("keeps missing metrics apart from zero", async () => {
    const { id } = await content();
    const post = await t.prisma.publishedPost.create({ data: { contentId: id, network: "facebook", publishedAt: new Date() } });
    const saved = await t.prisma.postAnalytics.create({ data: { publishedPostId: post.id, comments: 0 } });
    expect(saved).toMatchObject({ comments: 0, reach: null });
  });
});

describe("migrations", () => {
  const folder = (sql: string) => {
    const dir = mkdtempSync(join(tmpdir(), "ahapuzzle-migrations-"));
    mkdirSync(join(dir, "0001_test"));
    writeFileSync(join(dir, "0001_test", "migration.sql"), sql);
    return dir;
  };
  const tables = async (db: ReturnType<typeof createClient>) =>
    (await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map((r) => r.name);

  it("does nothing the second time", async () => expect(await migrate(t.raw)).toEqual([]));

  it("undoes everything when one statement fails", async () => {
    const db = createClient({ url: `file:${join(mkdtempSync(join(tmpdir(), "ahapuzzle-")), "x.db")}` });
    await expect(migrate(db, folder("CREATE TABLE a (id INTEGER);\nCREATE TABLE a (id INTEGER);\n"))).rejects.toThrow();
    expect(await tables(db)).toEqual(["_migrations"]);
    expect((await db.execute("SELECT * FROM _migrations")).rows).toHaveLength(0);
  });

  it("rejects empty and edited migrations", async () => {
    const db = createClient({ url: `file:${join(mkdtempSync(join(tmpdir(), "ahapuzzle-")), "y.db")}` });
    await expect(migrate(db, folder("-- nothing\n"))).rejects.toThrow(/empty/);
    await migrate(db, folder("CREATE TABLE a (id INTEGER);\n"));
    await expect(migrate(db, folder("CREATE TABLE b (id INTEGER);\n"))).rejects.toThrow(/changed/);
  });
});
