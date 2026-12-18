import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { decrypt, encrypt } from "@/server/crypto";
import * as fb from "@/server/facebook/connection";
import { loginUrl } from "@/server/facebook/graph";
import { fakeMeta, PAGE_TOKEN, SECRET, SETTINGS, USER_TOKEN } from "./fake-meta";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
let meta: ReturnType<typeof fakeMeta>;
const MINUTE = 60_000;
const now = new Date("2026-12-17T20:00:00Z");
const later = (minutes: number) => new Date(now.getTime() + minutes * MINUTE);

beforeAll(async () => {
  t = await createTestDb();
  await t.prisma.admin.create({ data: { email: "a@example.com", passwordHash: "x" } });
});
afterAll(() => t.close());
beforeEach(async () => {
  for (const [name, value] of Object.entries(SETTINGS)) vi.stubEnv(name, value);
  meta = fakeMeta();
  vi.stubGlobal("fetch", meta.fetch);
  await t.prisma.$transaction([t.prisma.session.deleteMany(), t.prisma.facebookConnection.deleteMany(), t.prisma.activityLog.deleteMany()]);
  await t.prisma.session.createMany({ data: ["mine", "other"].map((tokenHash) => ({ tokenHash, adminId: 1, expiresAt: later(600) })) });
});
afterEach(() => void (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

const stateFrom = (url: string) => new URL(url).searchParams.get("state")!;
const row = () => t.prisma.facebookConnection.findUnique({ where: { id: 1 } });
async function connect() {
  expect(await fb.finishLogin(t.prisma, "good-code", now)).toBeNull();
  expect(await fb.choosePage(t.prisma, "900", now)).toBeNull();
}

describe("encryption", () => {
  it("restores the text and never gives the same output twice", () => {
    const [a, b] = [encrypt("secret", "p"), encrypt("secret", "p")];
    expect(a).not.toBe(b);
    expect(a).not.toContain("secret");
    expect([decrypt(a, "p"), decrypt(b, "p")]).toEqual(["secret", "secret"]);
  });

  it("refuses changed values, other purposes and other keys", () => {
    const value = encrypt("secret", "p");
    const parts = value.split(".");
    for (let i = 1; i < 4; i++) {
      const bytes = Buffer.from(parts[i], "base64url");
      bytes[0] ^= 1;
      expect(() => decrypt(parts.with(i, bytes.toString("base64url")).join("."), "p")).toThrow();
    }
    expect(() => decrypt(value, "other")).toThrow();
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 8).toString("base64"));
    expect(() => decrypt(value, "p")).toThrow();
  });

  it.each(["", "short", Buffer.alloc(16).toString("base64")])("refuses the key %j", (key) => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", key);
    expect(() => encrypt("x", "p")).toThrow("TOKEN_ENCRYPTION_KEY must be 32 bytes in base64.");
  });
});

describe("login state", () => {
  it("sends the admin to Meta with the publishing and analytics permissions and no secret", () => {
    const url = new URL(loginUrl("abc"));
    expect(url.origin).toBe("https://www.facebook.com");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "111", redirect_uri: SETTINGS.META_REDIRECT_URI, response_type: "code", state: "abc",
      scope: "pages_show_list,pages_read_engagement,pages_manage_posts,read_insights,pages_read_user_content",
    });
    vi.stubEnv("META_CONFIG_ID", "77");
    const business = new URL(loginUrl("abc")).searchParams;
    expect([business.get("config_id"), business.get("scope")]).toEqual(["77", null]);
    expect(url.href).not.toContain(SECRET);
  });

  it("works once, for the session that started it, for ten minutes", async () => {
    const state = stateFrom(await fb.startLogin(t.prisma, "mine", now));
    expect(await fb.claimState(t.prisma, "forged".repeat(6), "mine", now)).toBe(false);
    expect(await fb.claimState(t.prisma, state, "other", now)).toBe(false);
    expect(await fb.claimState(t.prisma, state, "mine", later(10))).toBe(false);
    expect(await fb.claimState(t.prisma, state, "mine", later(9))).toBe(true);
    expect(await fb.claimState(t.prisma, state, "mine", later(9))).toBe(false);
  });

  it("is accepted only once when used several times at the same time", async () => {
    const state = stateFrom(await fb.startLogin(t.prisma, "mine", now));
    const results = await Promise.all([1, 2, 3, 4].map(() => fb.claimState(t.prisma, state, "mine", now)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("stores only a hash, replaces older logins, and ends with the session", async () => {
    const first = stateFrom(await fb.startLogin(t.prisma, "mine", now));
    const second = stateFrom(await fb.startLogin(t.prisma, "mine", now));
    const rows = await t.prisma.oAuthState.findMany();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(second);
    expect(await fb.claimState(t.prisma, first, "mine", now)).toBe(false);
    await t.prisma.session.delete({ where: { tokenHash: "mine" } });
    expect(await t.prisma.oAuthState.count()).toBe(0);
  });
});

describe("connecting", () => {
  it("keeps the Page token encrypted and drops the personal one", async () => {
    expect(await fb.finishLogin(t.prisma, "good-code", now)).toBeNull();
    expect(await fb.getStatus(t.prisma, now)).toMatchObject({ state: "choosing" });
    expect(JSON.stringify(await row())).not.toContain(USER_TOKEN);
    // Read-only Pages aren't offered, and the list carries no tokens.
    expect(await fb.listPageChoices(t.prisma, now)).toEqual([{ id: "900", name: "TheAhaSpot" }]);
    expect(await fb.choosePage(t.prisma, "900", now)).toBeNull();

    const saved = await row();
    expect(saved).toMatchObject({ pageId: "900", pageName: "TheAhaSpot", userToken: null, userTokenUntil: null });
    expect(JSON.stringify(saved)).not.toContain(PAGE_TOKEN);
    expect(decrypt(saved!.pageToken!, "facebook:page-token")).toBe(PAGE_TOKEN);
    const status = await fb.getStatus(t.prisma, now);
    expect(status.state).toBe("connected");
    expect(JSON.stringify(status)).not.toMatch(/token|v1\./i);
  });

  it("saves nothing when a permission is missing, the token is for another app, or the code is wrong", async () => {
    meta.scopes = ["pages_show_list"];
    expect(await fb.finishLogin(t.prisma, "good-code", now)).toBe("permissions");
    Object.assign(meta, { scopes: fakeMeta().scopes, tokenApp: "222" });
    expect(await fb.finishLogin(t.prisma, "good-code", now)).toBe("failed");
    meta.tokenApp = "111";
    await expect(fb.finishLogin(t.prisma, "bad-code", now)).rejects.toThrow("Meta answered with error 100.");
    expect(await row()).toBeNull();
  });

  it("refuses a Page that isn't theirs, is read-only, or is chosen too late", async () => {
    await fb.finishLogin(t.prisma, "good-code", now);
    expect(await fb.choosePage(t.prisma, "12345", now)).toBe("unavailable");
    expect(await fb.choosePage(t.prisma, "901", now)).toBe("unavailable");
    expect(await fb.choosePage(t.prisma, "900", later(60))).toBe("expired");
    expect(await fb.getStatus(t.prisma, later(61))).toMatchObject({ state: "none" });
    expect((await row())?.userToken).toBeNull();
  });

  it("puts no token in an error", async () => {
    meta.down = true;
    const error = await fb.finishLogin(t.prisma, "good-code", now).catch((e) => e);
    expect(`${error} ${JSON.stringify(error)}`).not.toMatch(/EAA|app-secret/);
  });
});

describe("a connected Page", () => {
  it("needs reconnecting after Meta refuses the token or its end date passes", async () => {
    meta.expiresAt = later(60).getTime() / 1000;
    meta.dataAccessExpiresAt = later(120).getTime() / 1000;
    await connect();
    expect(await fb.getStatus(t.prisma, now)).toMatchObject({ state: "connected", expiresAt: later(60) });
    expect(await fb.getStatus(t.prisma, later(60))).toMatchObject({ state: "reconnect" });
    expect(await fb.checkConnection(t.prisma, now)).toBe(true);
    meta.valid = false;
    expect(await fb.checkConnection(t.prisma, now)).toBe(false);
    expect(await fb.getStatus(t.prisma, now)).toMatchObject({ state: "reconnect" });
    Object.assign(meta, { valid: true });
    await connect();
    expect(await fb.getStatus(t.prisma, now)).toMatchObject({ state: "connected" });
  });

  it("keeps its status when Meta can't be reached", async () => {
    await connect();
    meta.down = true;
    await expect(fb.checkConnection(t.prisma, now)).rejects.toThrow();
    expect(await fb.getStatus(t.prisma, now)).toMatchObject({ state: "connected" });
  });

  it.each([[false, true], [true, false]])("deletes everything on disconnect (Meta down: %s)", async (down, confirmed) => {
    await connect();
    meta.down = down;
    expect(await fb.disconnect(t.prisma)).toBe(confirmed);
    expect(meta.calls.at(-1)).toMatchObject({ method: "DELETE", path: "555/permissions" });
    expect(await row()).toBeNull();
    expect((await t.prisma.activityLog.findMany()).map((a) => a.action).sort()).toEqual(["Facebook connected", "Facebook disconnected"]);
  });

  it("can exist only once", async () => {
    await expect(t.raw.execute(`INSERT INTO "FacebookConnection" ("id","userId","updatedAt") VALUES (2,'x','x')`)).rejects.toThrow(/CHECK/);
  });
});
