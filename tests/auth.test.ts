import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/server/auth/password.mjs";
import {
  LIMIT_WINDOW,
  LOCK_LENGTH,
  MAX_FAILURES_PER_EMAIL,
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
  await t.prisma.loginLock.deleteMany();
});

const attempt = (over: Partial<Parameters<typeof signIn>[1]> = {}, now = NOW) =>
  signIn(
    t.prisma,
    { email: "admin@example.com", password: PASSWORD, remember: false, clientKey: "home", emailKey: over.email ?? "admin", ...over },
    now,
  );
const wrong = (now = NOW) => attempt({ password: "wrong" }, now);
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
    expect(await findAdmin(t.prisma, await token(), NOW)).toEqual({ email: "admin@example.com" });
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

  it("blocks an email for exactly 5 hours after 5 wrong passwords", async () => {
    expect([MAX_FAILURES_PER_EMAIL, LOCK_LENGTH]).toEqual([5, 5 * 3_600_000]);
    for (let i = 0; i < 5; i++) expect(await wrong(later(i * 1000))).toEqual({ ok: false, reason: "invalid" });
    const lockedAt = 4000;
    // Even the right password, from another address.
    expect(await attempt({ clientKey: "elsewhere" }, later(lockedAt + 1))).toEqual({ ok: false, reason: "locked" });
    expect(await attempt({}, later(lockedAt + LOCK_LENGTH - 1))).toEqual({ ok: false, reason: "locked" });
    expect((await attempt({}, later(lockedAt + LOCK_LENGTH))).ok).toBe(true);
  });

  it("gives 5 new tries after the block ends", async () => {
    for (let i = 0; i < 5; i++) await wrong();
    const after = later(LOCK_LENGTH);
    for (let i = 0; i < 5; i++) expect(await wrong(after)).toEqual({ ok: false, reason: "invalid" });
    expect(await wrong(after)).toEqual({ ok: false, reason: "locked" });
  });

  it("starts counting again after a correct password", async () => {
    for (let i = 0; i < 4; i++) await wrong();
    expect((await attempt()).ok).toBe(true);
    for (let i = 0; i < 4; i++) await wrong();
    expect((await attempt()).ok).toBe(true);
  });

  it("treats unknown emails the same, and doesn't block other emails", async () => {
    const stranger = { email: "nobody@example.com" };
    for (let i = 0; i < 5; i++) expect(await attempt(stranger)).toEqual({ ok: false, reason: "invalid" });
    expect(await attempt(stranger)).toEqual({ ok: false, reason: "locked" });
    expect((await attempt()).ok).toBe(true);
  });

  it("keeps existing sessions while the email is blocked", async () => {
    const value = await token();
    for (let i = 0; i < 5; i++) await wrong();
    expect(await findAdmin(t.prisma, value, NOW)).not.toBeNull();
  });

  it("can't be bypassed by guessing in parallel", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => wrong()));
    expect(results.filter((r) => !r.ok && r.reason === "invalid")).toHaveLength(5);
    expect(results.filter((r) => !r.ok && r.reason === "locked")).toHaveLength(7);
  });

  it("limits one visitor who tries many emails", async () => {
    await t.prisma.loginAttempt.createMany({
      data: Array.from({ length: MAX_FAILURES_PER_VISITOR }, () => ({ clientKey: "home", createdAt: NOW })),
    });
    expect(await attempt()).toEqual({ ok: false, reason: "limited" });
    expect((await attempt({ clientKey: "elsewhere" })).ok).toBe(true);
    expect((await attempt({}, later(LIMIT_WINDOW))).ok).toBe(true);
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

  it("replaces the login, never prints the password, signs out every device and removes a block", async () => {
    const old = await token();
    for (let i = 0; i < 5; i++) await wrong();
    const result = run("New@Example.com", "a brand new password", "a brand new password");
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout + result.stderr).not.toContain("brand new");
    expect(await findAdmin(t.prisma, old, NOW)).toBeNull();
    expect(await t.prisma.loginLock.count()).toBe(0);
    expect((await attempt()).ok).toBe(false);
    expect((await attempt({ email: "new@example.com", password: "a brand new password" })).ok).toBe(true);
    expect(await t.prisma.admin.count()).toBe(1);
  });
});
