import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { expect, it } from "vitest";
import { migrate } from "@/scripts/migrate.mjs";

const TABLES = ["Content", "ContentOption", "MediaAsset", "ContentMedia", "PublishedPost", "ActivityLog"];
const read = async (db: Client) =>
  Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await db.execute(`SELECT * FROM "${t}"`)).rows.map((r) => ({ ...r }))])));

it("keeps every existing row when the import tables are added", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ahapuzzle-"));
  const db = createClient({ url: `file:${join(dir, "old.db")}` });
  try {
    const older = join(dir, "migrations");
    for (const name of ["0001_initial", "0002_login_lock", "0003_facebook_connection"])
      cpSync(`prisma/migrations/${name}`, join(older, name), { recursive: true });
    await migrate(db, older);
    const now = "2026-12-01T10:00:00.000+00:00";
    await db.batch([
      `INSERT INTO "Content" ("id","title","category","type","status","approvedAt","updatedAt") VALUES ('c1','Old','QUIZ','MULTIPLE_CHOICE','PUBLISHED','${now}','${now}')`,
      `INSERT INTO "ContentOption" ("id","contentId","position","text","isCorrect") VALUES ('o1','c1',0,'Mars',1)`,
      `INSERT INTO "MediaAsset" ("id","storageKey","url","fileName","fileType","width","height","sizeBytes","updatedAt") VALUES ('m1','k','u','f','image/png',1,1,1,'${now}')`,
      `INSERT INTO "ContentMedia" ("contentId","mediaId") VALUES ('c1','m1')`,
      `INSERT INTO "PublishedPost" ("id","contentId","network","publishedAt") VALUES ('p1','c1','FACEBOOK','${now}')`,
      `INSERT INTO "ActivityLog" ("id","action","contentId") VALUES ('a1','Created','c1')`,
    ]);
    const before = await read(db);

    expect(await migrate(db)).toEqual(["0004_chatgpt_import"]);
    const after = await read(db);
    for (const table of TABLES) {
      expect(before[table]).toHaveLength(1);
      expect(after[table]).toMatchObject(before[table]);
    }
    expect(after.Content[0]).toMatchObject({ format: "POST", language: "EN", origin: "MANUAL", fingerprint: null });
    expect(after.MediaAsset[0]).toMatchObject({ kind: "IMAGE", durationMs: null });
    expect((await db.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
