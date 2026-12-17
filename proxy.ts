import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/**
 * A quick redirect for visitors without a session cookie. This is not the
 * security check: `requireAdmin` verifies the session on every data read.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/((?!login$|logout$|_next/static/|_next/image$|icon.svg$).*)"] };
