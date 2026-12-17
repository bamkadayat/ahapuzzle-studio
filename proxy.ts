import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/**
 * A quick redirect for visitors without a session cookie. This is not the
 * security check: `requireAdmin` verifies the session on every data read.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  // Server actions check the login themselves. A redirect here would replace the
  // page, and with it any unsaved text.
  if (request.method === "POST" && request.headers.has("next-action")) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

/** Everything needs a login except the pages and files listed here. */
export const config = { matcher: ["/((?!login$|logout$|privacy$|data-deletion$|terms$|_next/static/|_next/image$|icon.svg$).*)"] };
