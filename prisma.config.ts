import { defineConfig } from "prisma/config";

// Prisma only generates the client and migration SQL here.
// `scripts/migrate.mjs` connects to the database and applies the SQL.
export default defineConfig({
  schema: "prisma/schema.prisma",
  // Never opened. Without it, `migrate diff` writes an empty file and reports success.
  datasource: { url: "file:./unused.db" },
});
