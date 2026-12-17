import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { migrate } from "@/scripts/migrate.mjs";
import { PrismaClient } from "@/server/generated/prisma/client";

/** A real, temporary database built from the actual migrations. */
export async function createTestDb({ onQuery }: { onQuery?: (sql: string, params: string) => void } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ahapuzzle-"));
  const url = `file:${join(dir, "test.db")}`;
  const raw = createClient({ url });
  await migrate(raw);
  const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url }), log: [{ emit: "event", level: "query" }] });
  prisma.$on("query", (e) => onQuery?.(e.query, e.params));
  return {
    url,
    raw,
    prisma,
    async close() {
      await prisma.$disconnect();
      raw.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
