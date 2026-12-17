import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/server/auth/password.mjs";
import {
  LIMIT_WINDOW,
  MAX_FAILURES_PER_VISITOR,
  MAX_FAILURES_TOTAL,
  REMEMBERED_SESSION_LENGTH,
  SESSION_LENGTH,
  findAdmin,
  signIn,
  signOut,
} from "@/server/auth/service";
import { createTestDb } from "./test-db";

const PASSWORD = "correct horse battery";
const NOW = new Date("2026-12-17T12:00:00Z");
const later = (ms: number) => new Date(NOW.getTime() + ms);

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  t = await createTestDb();
  await t.prisma.admin.create({ data: { email: "admin@example.com", passwordHash: await hashPassword(PASSWORD) } });
});
afterAll(() => t.close());
beforeEach(async () => {
  await t.prisma.session.deleteMany();
  await t.prisma.loginAttempt.deleteMany();
});

const attempt = (over: Partial<Parameters<typeof signIn>[1]> = {}, now = NOW) =>
  signIn(t.prisma, { email: "admin@example.com", password: PASSWORD, remember: false, clientKey: "home", ...over }, now);
async function token(over = {}) {
  const result = await attempt(over);
  if (!result.ok) throw new Error(result.reason);
  return result.token;
}

describe("passwords", () => {
  it("accepts only the right password and never repeats a hash", async () => {
    const [a, b] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);
    expect(a).not.toBe(b);
    expect(a).not.toContain(PASSWORD);
    expect(await verifyPassword(PASSWORD, a)).toBe(true);
    expect(await verifyPassword(`${PASSWORD} `, a)).toBe(false);
    expect(await verifyPassword(PASSWORD, "nonsense")).toBe(false);
  });
});

describe("sessions", () => {
  it("signs in and recognises the session", async () => {
    expect(await findAdmin(t.prisma, await token({ email: "  ADMIN@example.com " }), NOW)).toEqual({ email: "admin@example.com" });
  });

  it("stores only a hash of the token", async () => {
    const value = await token();
    expect(JSON.stringify(await t.prisma.session.findMany())).not.toContain(value);
  });

  it("rejects missing, unknown and expired tokens", async () => {
    const value = await token();
    expect(await findAdmin(t.prisma, undefined, NOW)).toBeNull();
    expect(await findAdmin(t.prisma, "made-up", NOW)).toBeNull();
    expect(await findAdmin(t.prisma, value, later(SESSION_LENGTH - 1))).not.toBeNull();
    expect(await findAdmin(t.prisma, value, later(SESSION_LENGTH))).toBeNull();
  });

  it("lasts longer with Remember me", async () => {
    const value = await token({ remember: true });
    expect(await findAdmin(t.prisma, value, later(REMEMBERED_SESSION_LENGTH - 1))).not.toBeNull();
    expect(await findAdmin(t.prisma, value, later(REMEMBERED_SESSION_LENGTH))).toBeNull();
  });

  it("ends on sign-out, without ending other sessions", async () => {
    const [a, b] = [await token(), await token()];
    await signOut(t.prisma, a);
    expect(await findAdmin(t.prisma, a, NOW)).toBeNull();
    expect(await findAdmin(t.prisma, b, NOW)).not.toBeNull();
  });
});

describe("failed sign-ins", () => {
  it("gives the same answer for a wrong email and a wrong password", async () => {
    expect(await attempt({ password: "wrong" })).toEqual({ ok: false, reason: "invalid" });
    expect(await attempt({ email: "nobody@example.com" })).toEqual({ ok: false, reason: "invalid" });
    expect(await t.prisma.session.count()).toBe(0);
  });

  it("blocks one visitor after too many failures, then lets them back in", async () => {
    for (let i = 0; i < MAX_FAILURES_PER_VISITOR; i++) await attempt({ password: "wrong" });
    expect(await attempt()).toEqual({ ok: false, reason: "limited" });
    expect((await attempt({ clientKey: "elsewhere" })).ok).toBe(true);
    expect((await attempt({}, later(LIMIT_WINDOW))).ok).toBe(true);
  });

  it("can't be bypassed by guessing in parallel", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => attempt({ password: "wrong" })));
    expect(results.filter((r) => !r.ok && r.reason === "invalid").length).toBeLessThanOrEqual(MAX_FAILURES_PER_VISITOR);
  });

  it("stops guessing spread over many addresses", async () => {
    await t.prisma.loginAttempt.createMany({
      data: Array.from({ length: MAX_FAILURES_TOTAL }, (_, i) => ({ clientKey: `bot-${i}`, createdAt: NOW })),
    });
    expect(await attempt()).toEqual({ ok: false, reason: "limited" });
  });
});

describe("setup command", () => {
  const run = (...lines: string[]) =>
    spawnSync(process.execPath, ["scripts/setup-admin.mjs"], {
      input: lines.map((l) => `${l}\n`).join(""),
      env: { ...process.env, TURSO_DATABASE_URL: t.url, TURSO_AUTH_TOKEN: "" },
      encoding: "utf8",
    });

  it("refuses weak or mistyped passwords and changes nothing", async () => {
    const before = await t.prisma.admin.findFirst();
    expect(run("new@example.com", "short", "short").status).toBe(1);
    expect(run("new@example.com", "long enough password", "different password").status).toBe(1);
    expect(run("not-an-email").status).toBe(1);
    expect(run("new@example.com").status).toBe(1);
    expect(await t.prisma.admin.findFirst()).toEqual(before);
  });

  it("replaces the login, never prints the password, and signs out every device", async () => {
    const old = await token();
    const result = run("New@Example.com", "a brand new password", "a brand new password");
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout + result.stderr).not.toContain("brand new");
    expect(await findAdmin(t.prisma, old, NOW)).toBeNull();
    expect((await attempt()).ok).toBe(false);
    expect((await attempt({ email: "new@example.com", password: "a brand new password" })).ok).toBe(true);
    expect(await t.prisma.admin.count()).toBe(1);
  });
});
