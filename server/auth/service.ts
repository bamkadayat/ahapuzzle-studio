import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/server/generated/prisma/client";
import { hashPassword, verifyPassword } from "./password.mjs";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** This many wrong passwords in a row for one email block it for `LOCK_LENGTH`. */
export const MAX_FAILURES_PER_EMAIL = 5;
export const LOCK_LENGTH = 5 * HOUR;

/** Limits one visitor who tries many different emails. */
export const LIMIT_WINDOW = 15 * MINUTE;
export const MAX_FAILURES_PER_VISITOR = 20;
/** A backstop for guessing spread over many addresses. */
export const MAX_FAILURES_TOTAL = 100;
export const SESSION_LENGTH = 12 * HOUR;
export const REMEMBERED_SESSION_LENGTH = 30 * DAY;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// Checked when the email is unknown, so both failures take equally long.
let decoy: Promise<string> | undefined;

export type SignInInput = { email: string; password: string; remember: boolean; emailKey: string; clientKey: string };
export type SignInResult =
  | { ok: true; token: string; expiresAt: Date }
  | { ok: false; reason: "invalid" | "locked" | "limited" };

/**
 * Counts a try and reads the lock in one statement, so parallel guesses can't
 * slip past the limit. Returns false while the email is blocked.
 *
 * The lock starts with the last allowed try. A correct password removes it.
 * Tries made while blocked change nothing, so they never extend the wait.
 */
async function reserveTry(db: PrismaClient, emailKey: string, now: Date): Promise<boolean> {
  const staleBefore = new Date(now.getTime() - LOCK_LENGTH);
  const lockedUntil = new Date(now.getTime() + LOCK_LENGTH);
  const rows = await db.$queryRaw<{ failures: number }[]>`
    INSERT INTO "LoginLock" ("emailKey", "failures", "lastFailedAt", "lockedUntil")
    VALUES (${emailKey}, 1, ${now}, NULL)
    ON CONFLICT ("emailKey") DO UPDATE SET
      "failures" = CASE WHEN "lastFailedAt" <= ${staleBefore} THEN 1 ELSE "failures" + 1 END,
      "lockedUntil" = CASE
        WHEN "lastFailedAt" > ${staleBefore} AND "failures" + 1 >= ${MAX_FAILURES_PER_EMAIL} THEN ${lockedUntil}
        ELSE NULL
      END,
      "lastFailedAt" = excluded."lastFailedAt"
    WHERE "lockedUntil" IS NULL OR "lockedUntil" <= ${now}
    RETURNING "failures"`;
  return rows.length === 1;
}

export async function signIn(db: PrismaClient, input: SignInInput, now = new Date()): Promise<SignInResult> {
  if (!(await reserveTry(db, input.emailKey, now))) return { ok: false, reason: "locked" };

  // Also counted before the password check, for the same reason.
  const attempt = await db.loginAttempt.create({ data: { clientKey: input.clientKey, createdAt: now } });
  const [recent] = await db.$queryRaw<{ total: number | bigint; byVisitor: number | bigint }[]>`
    SELECT COUNT(*) AS "total", COUNT(CASE WHEN "clientKey" = ${input.clientKey} THEN 1 END) AS "byVisitor"
    FROM "LoginAttempt"
    WHERE "createdAt" > ${new Date(now.getTime() - LIMIT_WINDOW)}`;
  if (Number(recent.byVisitor) > MAX_FAILURES_PER_VISITOR || Number(recent.total) > MAX_FAILURES_TOTAL) {
    // Blocked tries don't count, so the wait never grows.
    await db.loginAttempt.deleteMany({ where: { id: attempt.id } });
    return { ok: false, reason: "limited" };
  }

  const admin = await db.admin.findUnique({
    where: { email: input.email },
    select: { id: true, passwordHash: true },
  });
  const stored = admin?.passwordHash ?? (await (decoy ??= hashPassword(randomBytes(16).toString("hex"))));
  const matches = await verifyPassword(input.password, stored);
  if (!admin || !matches) return { ok: false, reason: "invalid" };

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + (input.remember ? REMEMBERED_SESSION_LENGTH : SESSION_LENGTH));
  await db.$transaction([
    db.session.create({ data: { tokenHash: hashToken(token), adminId: admin.id, createdAt: now, expiresAt } }),
    db.session.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.loginLock.deleteMany({
      where: { OR: [{ emailKey: input.emailKey }, { lastFailedAt: { lt: new Date(now.getTime() - DAY) } }] },
    }),
    db.loginAttempt.deleteMany({
      where: { OR: [{ clientKey: input.clientKey }, { createdAt: { lt: new Date(now.getTime() - DAY) } }] },
    }),
  ]);
  return { ok: true, token, expiresAt };
}

export async function findAdmin(
  db: PrismaClient,
  token: string | undefined,
  now = new Date(),
): Promise<{ email: string } | null> {
  if (!token) return null;
  // Runs on every page, so it is one joined query instead of Prisma's two.
  const [admin] = await db.$queryRaw<{ email: string }[]>`
    SELECT a."email"
    FROM "Session" s JOIN "Admin" a ON a."id" = s."adminId"
    WHERE s."tokenHash" = ${hashToken(token)} AND s."expiresAt" > ${now}`;
  return admin ?? null;
}

export async function signOut(db: PrismaClient, token: string | undefined): Promise<void> {
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}
