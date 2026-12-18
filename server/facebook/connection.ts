import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { decrypt, encrypt } from "@/server/crypto";
import type { PrismaClient } from "@/server/generated/prisma/client";
import * as graph from "./graph";

const MINUTE = 60_000;
const STATE_LENGTH = 10 * MINUTE;
/** Time to choose a Page before the personal token is useless. */
const CHOICE_LENGTH = 60 * MINUTE;

const USER_TOKEN = "facebook:user-token";
const PAGE_TOKEN = "facebook:page-token";
const ONLY = { id: 1 } as const;

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

/** Starts a login and returns Meta's address for it. */
export async function startLogin(db: PrismaClient, sessionHash: string, now = new Date()): Promise<string> {
  const state = randomBytes(32).toString("base64url");
  const url = graph.loginUrl(state);
  await db.$transaction([
    // Only the newest login of a session can be finished.
    db.oAuthState.deleteMany({ where: { OR: [{ sessionHash }, { expiresAt: { lte: now } }] } }),
    db.oAuthState.create({ data: { stateHash: hash(state), sessionHash, expiresAt: new Date(now.getTime() + STATE_LENGTH) } }),
  ]);
  return url;
}

/** True once, and only for the session that started the login. */
export async function claimState(db: PrismaClient, state: string, sessionHash: string, now = new Date()): Promise<boolean> {
  const { count } = await db.oAuthState.deleteMany({ where: { stateHash: hash(state), sessionHash, expiresAt: { gt: now } } });
  return count === 1;
}

/** Checks what Facebook returned and keeps the personal token until a Page is chosen. */
export async function finishLogin(db: PrismaClient, code: string, now = new Date()): Promise<"permissions" | "failed" | null> {
  const token = await graph.exchangeCode(code);
  const info = await graph.inspectToken(token);
  if (!info.valid || !info.userId) return "failed";
  if (info.missing.length) return "permissions";
  const data = {
    userId: info.userId,
    userToken: encrypt(token, USER_TOKEN),
    userTokenUntil: new Date(now.getTime() + CHOICE_LENGTH),
  };
  // A connected Page keeps working until another one is chosen.
  await db.facebookConnection.upsert({ where: ONLY, create: data, update: data });
  return null;
}

async function pendingToken(db: PrismaClient, now: Date): Promise<string | null> {
  const row = await db.facebookConnection.findUnique({ where: ONLY, select: { userToken: true, userTokenUntil: true } });
  if (!row?.userToken || !row.userTokenUntil || row.userTokenUntil <= now) return null;
  return decrypt(row.userToken, USER_TOKEN);
}

export async function listPageChoices(db: PrismaClient, now = new Date()): Promise<{ id: string; name: string }[] | null> {
  const token = await pendingToken(db, now);
  if (!token) return null;
  return (await graph.listPages(token)).map(({ id, name }) => ({ id, name }));
}

export async function choosePage(db: PrismaClient, pageId: string, now = new Date()): Promise<"expired" | "unavailable" | null> {
  const token = await pendingToken(db, now);
  if (!token) return "expired";
  const page = (await graph.listPages(token, { withTokens: true })).find((p) => p.id === pageId);
  if (!page?.token) return "unavailable";
  const info = await graph.inspectToken(page.token);
  if (!info.valid) return "unavailable";
  await db.$transaction([
    db.facebookConnection.update({
      where: ONLY,
      data: {
        pageId: page.id,
        pageName: page.name,
        pageToken: encrypt(page.token, PAGE_TOKEN),
        expiresAt: info.expiresAt,
        needsReconnect: false,
        checkedAt: now,
        userToken: null,
        userTokenUntil: null,
      },
    }),
    db.activityLog.create({ data: { action: "Facebook connected", contentTitle: page.name } }),
  ]);
  return null;
}

export type ConnectionStatus = {
  state: "none" | "choosing" | "connected" | "reconnect";
  pageName: string | null;
  expiresAt: Date | null;
  checkedAt: Date | null;
};

/** What Settings shows. It never includes a token. */
export async function getStatus(db: PrismaClient, now = new Date()): Promise<ConnectionStatus> {
  const row = await db.facebookConnection.findUnique({
    where: ONLY,
    select: { pageId: true, pageName: true, expiresAt: true, needsReconnect: true, checkedAt: true, userTokenUntil: true },
  });
  const details = { pageName: row?.pageName ?? null, expiresAt: row?.expiresAt ?? null, checkedAt: row?.checkedAt ?? null };
  if (row?.userTokenUntil && row.userTokenUntil > now) return { state: "choosing", ...details };
  // No Page was chosen in time, so the personal token has no use any more.
  if (row?.userTokenUntil) await db.facebookConnection.updateMany({ where: { userTokenUntil: { lte: now } }, data: { userToken: null, userTokenUntil: null } });
  if (!row?.pageId) return { state: "none", ...details };
  const ended = row.needsReconnect || (row.expiresAt !== null && row.expiresAt <= now);
  return { state: ended ? "reconnect" : "connected", ...details };
}

/** Asks Meta whether the stored Page token still works, and remembers the answer. */
export async function checkConnection(db: PrismaClient, now = new Date()): Promise<boolean> {
  const row = await db.facebookConnection.findUnique({ where: ONLY, select: { pageToken: true } });
  if (!row?.pageToken) return false;
  const info = await graph.inspectToken(decrypt(row.pageToken, PAGE_TOKEN));
  const works = info.valid && info.missing.length === 0;
  await db.facebookConnection.update({
    where: ONLY,
    data: { needsReconnect: !works, checkedAt: now, ...(works && { expiresAt: info.expiresAt }) },
  });
  return works;
}

/**
 * Deletes everything stored about the connection, even when Meta can't be
 * reached. Returns whether Meta confirmed that the permission is withdrawn.
 */
export async function disconnect(db: PrismaClient): Promise<boolean> {
  const row = await db.facebookConnection.findUnique({ where: ONLY, select: { userId: true, pageName: true } });
  if (!row) return true;
  const revoked = await graph.revoke(row.userId).then(
    () => true,
    () => false,
  );
  await db.$transaction([
    db.facebookConnection.deleteMany(),
    db.activityLog.create({ data: { action: "Facebook disconnected", contentTitle: row.pageName ?? "No Page chosen" } }),
  ]);
  return revoked;
}

/** The Page to publish to, or null when it isn't connected or needs reconnecting. */
export async function pageAccess(db: PrismaClient, now = new Date()): Promise<{ pageId: string; pageName: string; token: string } | null> {
  const row = await db.facebookConnection.findUnique({
    where: ONLY,
    select: { pageId: true, pageName: true, pageToken: true, needsReconnect: true, expiresAt: true },
  });
  if (!row?.pageId || !row.pageToken || row.needsReconnect || (row.expiresAt && row.expiresAt <= now)) return null;
  return { pageId: row.pageId, pageName: row.pageName ?? "your Page", token: decrypt(row.pageToken, PAGE_TOKEN) };
}

/** Meta refused the token, so the admin has to connect again. */
export async function markRefused(db: PrismaClient): Promise<void> {
  await db.facebookConnection.updateMany({ data: { needsReconnect: true } });
}
