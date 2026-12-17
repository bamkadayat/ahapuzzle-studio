import { beforeEach, describe, expect, it, vi } from "vitest";

const touched = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/data/db", () => ({ db: () => (touched(), {}) }));
// Nobody is signed in. The real requireAdmin redirects, which also throws.
vi.mock("@/server/auth/session", () => ({
  getAdmin: async () => null,
  getSessionHash: async () => null,
  requireAdmin: async () => {
    throw new Error("signed out");
  },
}));

const reads = await import("@/server/data/content");
const actions = { ...(await import("@/server/content/actions")), ...(await import("@/server/media/actions")), ...(await import("@/server/facebook/actions")), ...(await import("@/server/import/actions")) };

beforeEach(() => touched.mockClear());

describe("without a login", () => {
  // Covers every export, so a new function without a check fails here.
  it.each(Object.entries(reads))("%s reads nothing", async (_name, read) => {
    await expect((read as (...args: unknown[]) => Promise<unknown>)("2026-12", "Europe/Oslo")).rejects.toThrow("signed out");
    expect(touched).not.toHaveBeenCalled();
  });

  it.each(Object.entries(actions))("%s changes nothing", async (_name, action) => {
    expect(await (action as (request: unknown) => Promise<object>)({ anything: true })).toMatchObject({ ok: false, error: expect.stringContaining("signed out") });
    expect(touched).not.toHaveBeenCalled();
  });
});

it("sends a Facebook callback without a login to the sign-in page", async () => {
  touched.mockClear();
  const { GET } = await import("@/app/api/integrations/facebook/callback/route");
  const response = await GET(new Request("https://example.com/api/integrations/facebook/callback?code=x&state=" + "s".repeat(43)));
  expect(response.headers.get("location")).toBe("/login");
  expect(touched).not.toHaveBeenCalled();
});
