import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/session-cookie";
import { signOut } from "@/server/auth/service";
import { db } from "@/server/data/db";

/**
 * A normal form post, not a server action. The browser then loads a new page,
 * which clears the private pages Next.js keeps hidden in the tab.
 */
export async function POST(): Promise<Response> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  // Removed first, so this browser is signed out even if the database is down.
  jar.set(SESSION_COOKIE, "", { ...SESSION_COOKIE_OPTIONS, maxAge: 0 });
  try {
    await signOut(db(), token);
  } catch (error) {
    console.error("Session removal failed:", error instanceof Error ? error.name : "unknown error");
  }
  return new Response(null, { status: 303, headers: { Location: "/login" } });
}
