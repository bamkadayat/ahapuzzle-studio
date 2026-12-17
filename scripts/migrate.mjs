import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";

const MIGRATIONS = fileURLToPath(new URL("../prisma/migrations/", import.meta.url));

/** Splits Prisma's SQL into statements. Each one ends with ";" at the end of a line. */
export function splitStatements(sql) {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;[ \t]*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Applies each new migration once, in name order. A migration and its record
 * are one transaction, so a failure leaves nothing half done.
 */
export async function migrate(db, directory = MIGRATIONS) {
  await db.execute(
    `CREATE TABLE IF NOT EXISTS "_migrations" ("name" TEXT PRIMARY KEY, "checksum" TEXT NOT NULL, "appliedAt" TEXT NOT NULL)`,
  );
  const done = new Map(
    (await db.execute(`SELECT "name", "checksum" FROM "_migrations"`)).rows.map((r) => [r.name, r.checksum]),
  );
  const names = (await readdir(directory, { withFileTypes: true }))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  const applied = [];
  for (const name of names) {
    const sql = await readFile(`${directory}/${name}/migration.sql`, "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    if (done.has(name)) {
      if (done.get(name) !== checksum)
        throw new Error(`Migration ${name} was changed after it was applied. Add a new migration instead.`);
      continue;
    }
    const statements = splitStatements(sql);
    if (!statements.length) throw new Error(`Migration ${name} is empty.`);
    await db.migrate([
      ...statements,
      {
        sql: `INSERT INTO "_migrations" ("name", "checksum", "appliedAt") VALUES (?, ?, ?)`,
        args: [name, checksum, new Date().toISOString()],
      },
    ]);
    applied.push(name);
  }
  return applied;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
  if (!url) {
    console.error("TURSO_DATABASE_URL is missing. Add it to .env.local.");
    process.exit(1);
  }
  const db = createClient({ url, authToken: authToken || undefined });
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "The database is already up to date.");
  } catch (error) {
    console.error(`Migration failed: ${error.message}`);
    if (String(error.message).includes("401"))
      console.error("Turso rejected the token. Use a database token, not an account API token.");
    process.exitCode = 1;
  } finally {
    db.close();
  }
}
