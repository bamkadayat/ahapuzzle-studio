import { existsSync, readdirSync } from "node:fs";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { LEGAL_PAGES } from "@/lib/legal";
import { config, proxy, PUBLIC_NOT_FOUND, STUDIO_SECTIONS } from "@/proxy";

/** What a visitor without a login gets: the page itself, the sign-in page, or the not-found page. */
function outcome(path: string): "page" | "login" | "not-found" {
  const url = `https://example.com${path}`;
  if (!doesProxyMatch({ config, nextConfig: {}, url })) return "page";
  const response = proxy(new NextRequest(url));
  if (response.headers.get("location") === "https://example.com/login") return "login";
  if (response.headers.get("x-middleware-rewrite") === `https://example.com${PUBLIC_NOT_FOUND}`) return "not-found";
  throw new Error(`Unexpected answer for ${path}`);
}

describe("pages without a login", () => {
  it.each([...LEGAL_PAGES.map((p) => p.href), "/login"])("%s is public", (path) => expect(outcome(path)).toBe("page"));

  it.each(["/", "/content", "/content/new", "/content/terms", "/images", "/approvals", "/calendar", "/analytics", "/activity", "/settings", "/settings/x", "/api/integrations/facebook/callback"])(
    "%s needs a login",
    (path) => expect(outcome(path)).toBe("login"),
  );

  // Lookalikes and typos get the public not-found page, never a studio page.
  it.each(["/privacy/settings", "/privacy-settings", "/terms/..%2fsettings", "/data-deletion2", "/nothing-here", "/Content"])(
    "%s shows the public not-found page",
    (path) => expect(outcome(path)).toBe("not-found"),
  );

  it("needs a login for every studio section", () => {
    const sections = readdirSync("app/(studio)", { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    expect(sections.length).toBeGreaterThan(5);
    for (const section of [...sections, "api"]) expect(STUDIO_SECTIONS, section).toContain(section);
  });

  it("rewrites to an address with no page", () => {
    expect(existsSync(`app${PUBLIC_NOT_FOUND}`)).toBe(false);
  });
});
