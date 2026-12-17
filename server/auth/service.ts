import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/server/generated/prisma/client";
import { hashPassword, verifyPassword } from "./password.mjs";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const LIMIT_WINDOW = 15 * MINUTE;
export const MAX_FAILURES_PER_VISITOR = 5;
/** A backstop for guessing spread over many addresses. */
export const MAX_FAILURES_TOTAL = 100;
export const SESSION_LENGTH = 12 * HOUR;
export const REMEMBERED_SESSION_LENGTH = 30 * DAY;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// Checked when the email is unknown, so both failures take equally long.
let decoy: Promise<string> | undefined;

export type SignInInput = { email: string; password: string; remember: boolean; clientKey: string };
export type SignInResult = { ok: true; token: string; expiresAt: Date } | { ok: false; reason: "invalid" | "limited" };

export async function signIn(db: PrismaClient, input: SignInInput, now = new Date()): Promise<SignInResult> {
  // Count the attempt before checking the password, so parallel guesses can't slip past the limit.
  const attempt = await db.loginAttempt.create({ data: { clientKey: input.clientKey, createdAt: now } });
  const recent = { createdAt: { gt: new Date(now.getTime() - LIMIT_WINDOW) } };
  const [byVisitor, total] = await Promise.all([
    db.loginAttempt.count({ where: { ...recent, clientKey: input.clientKey } }),
    db.loginAttempt.count({ where: recent }),
  ]);
  if (byVisitor > MAX_FAILURES_PER_VISITOR || total > MAX_FAILURES_TOTAL) {
    // Blocked tries don't count, so the wait never grows.
    await db.loginAttempt.deleteMany({ where: { id: attempt.id } });
    return { ok: false, reason: "limited" };
  }

  const admin = await db.admin.findUnique({ where: { email: input.email.trim().toLowerCase() } });
  const stored = admin?.passwordHash ?? (await (decoy ??= hashPassword(randomBytes(16).toString("hex"))));
  const matches = await verifyPassword(input.password, stored);
  if (!admin || !matches) return { ok: false, reason: "invalid" };

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + (input.remember ? REMEMBERED_SESSION_LENGTH : SESSION_LENGTH));
  await db.$transaction([
    db.session.create({ data: { tokenHash: hashToken(token), adminId: admin.id, createdAt: now, expiresAt } }),
    db.session.deleteMany({ where: { expiresAt: { lte: now } } }),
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
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { expiresAt: true, admin: { select: { email: true } } },
  });
  return session && session.expiresAt > now ? session.admin : null;
}

export async function signOut(db: PrismaClient, token: string | undefined): Promise<void> {
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}
