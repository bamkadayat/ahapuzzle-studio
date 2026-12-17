import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "@/server/auth/password.mjs";
import { findAdmin, signIn } from "@/server/auth/service";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
const queries: { sql: string; params: string }[] = [];

beforeAll(async () => {
  t = await createTestDb({ onQuery: (sql, params) => queries.push({ sql, params }) });
  await t.prisma.admin.create({ data: { email: "admin@example.com", passwordHash: await hashPassword("right password") } });
});
afterAll(() => t.close());
beforeEach(() => void (queries.length = 0));

const input = { email: "admin@example.com", password: "right password", remember: false, emailKey: "e", clientKey: "c" };

/** SQLite reports "SCAN" when it reads a whole table or index. */
async function fullScans(list: string[]) {
  const scans: string[] = [];
  for (const sql of list.filter((q) => /^\s*(SELECT|INSERT|UPDATE|DELETE)/i.test(q))) {
    const args = Array.from({ length: (sql.match(/\?/g) ?? []).length }, () => "");
    const plan = await t.raw.execute({ sql: `EXPLAIN QUERY PLAN ${sql}`, args });
    for (const row of plan.rows) if (/^SCAN (?!CONSTANT)/.test(String(row.detail))) scans.push(`${row.detail} <- ${sql}`);
  }
  return scans;
}

describe("speed", () => {
  it("checks a session with one indexed query", async () => {
    const result = await signIn(t.prisma, input);
    if (!result.ok) throw new Error(result.reason);
    queries.length = 0;
    expect(await findAdmin(t.prisma, result.token)).toEqual({ email: "admin@example.com" });
    expect(queries).toHaveLength(1);
    expect(await fullScans(queries.map((q) => q.sql))).toEqual([]);
  });

  it("signs in without reading a whole table", async () => {
    await signIn(t.prisma, input);
    expect(queries.length).toBeGreaterThan(4);
    expect(await fullScans(queries.map((q) => q.sql))).toEqual([]);
  });

  it("notices a full table read", async () => {
    expect(await fullScans([`SELECT * FROM "Content" WHERE "caption" = ?`])).toHaveLength(1);
  });
});

describe("SQL injection", () => {
  const ATTACKS = [`' OR '1'='1`, `' OR 1=1 --`, `"; DROP TABLE "Admin"; --`, `admin@example.com' --`, `') UNION SELECT 1 --`];

  it("treats hostile text as plain data in every sign-in field", async () => {
    for (const attack of ATTACKS) {
      const tries = [
        { ...input, password: attack },
        { ...input, email: attack },
        { ...input, emailKey: attack, password: "wrong" },
        { ...input, clientKey: attack, password: "wrong" },
      ];
      for (const [i, attempt] of tries.entries())
        expect((await signIn(t.prisma, { ...attempt, emailKey: i === 2 ? attack : `${attack}-${i}` })).ok).toBe(false);
      expect(await findAdmin(t.prisma, attack)).toBeNull();
    }
    expect(await t.prisma.admin.count()).toBe(1);
  });

  it("sends values separately from the SQL", async () => {
    const marker = "marker-5f2c";
    await signIn(t.prisma, { ...input, email: marker, emailKey: marker, clientKey: marker });
    expect(queries.some((q) => q.params.includes(marker))).toBe(true);
    expect(queries.filter((q) => q.sql.includes(marker))).toEqual([]);
  });
});
