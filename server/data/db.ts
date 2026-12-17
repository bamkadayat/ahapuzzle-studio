import "server-only";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/server/generated/prisma/client";

function create() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("TURSO_DATABASE_URL is not set.");
  return new PrismaClient({
    adapter: new PrismaLibSql({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined }),
  });
}

// Reuse one client, including across hot reloads in development.
const store = globalThis as unknown as { prisma?: PrismaClient };

/** Created on first use, so a build doesn't need database credentials. */
export function db(): PrismaClient {
  return (store.prisma ??= create());
}
