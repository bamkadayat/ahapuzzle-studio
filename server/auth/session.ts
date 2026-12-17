import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { SESSION_COOKIE } from "@/lib/session-cookie";
import { db } from "@/server/data/db";
import { findAdmin } from "./service";

/** The signed-in admin, or null. Checked against the database once per request. */
export const getAdmin = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // Expiry depends on the current time, so never check it while pre-rendering.
  await connection();
  return findAdmin(db(), token);
});

/** Call this at the start of every private data read and server action. */
export async function requireAdmin(): Promise<{ email: string }> {
  return (await getAdmin()) ?? redirect("/login");
}
