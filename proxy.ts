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
  // Studio sections send visitors to sign in. Any other address shows the public
  // not-found page. It is rewritten to an address with no page, so a lookalike
  // address can never reach a studio page.
  if (STUDIO_SECTIONS.has(request.nextUrl.pathname.split("/")[1])) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.rewrite(new URL(PUBLIC_NOT_FOUND, request.url));
}

/** The first part of every address that needs a login. "" is the dashboard. */
export const STUDIO_SECTIONS = new Set(["", "content", "images", "approvals", "calendar", "analytics", "activity", "settings", "api"]);
/** No page lives here, so Next.js answers 404 with the not-found page. */
export const PUBLIC_NOT_FOUND = "/_page-not-found";

/** Everything needs a login except the pages and files listed here. */
export const config = { matcher: ["/((?!login$|logout$|privacy$|data-deletion$|terms$|_next/static/|_next/image$|icon.png$|apple-icon.png$).*)"] };
