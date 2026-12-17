import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { LEGAL_PAGES } from "@/lib/legal";
import { config, proxy } from "@/proxy";

/** True when a visitor without a login is sent to the sign-in page. */
function needsLogin(path: string): boolean {
  const url = `https://example.com${path}`;
  if (!doesProxyMatch({ config, nextConfig: {}, url })) return false;
  return proxy(new NextRequest(url)).headers.get("location") === "https://example.com/login";
}

describe("pages without a login", () => {
  it.each([...LEGAL_PAGES.map((p) => p.href), "/login"])("%s is public", (path) => expect(needsLogin(path)).toBe(false));

  it.each([
    "/",
    "/content",
    "/content/new",
    "/images",
    "/approvals",
    "/calendar",
    "/analytics",
    "/settings",
    // Lookalikes must not slip through.
    "/privacy/settings",
    "/privacy-settings",
    "/terms/..%2fsettings",
    "/data-deletion2",
    "/content/terms",
    "/api/integrations/facebook/callback",
  ])("%s needs a login", (path) => expect(needsLogin(path)).toBe(true));
});
