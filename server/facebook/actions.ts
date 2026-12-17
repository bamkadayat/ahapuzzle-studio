"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdmin, getSessionHash } from "@/server/auth/session";
import { canEncrypt } from "@/server/crypto";
import { db } from "@/server/data/db";
import * as connection from "./connection";
import { isConfigured } from "./graph";

type Failure = { ok: false; error: string };
type Result = { ok: true; goTo?: string } | Failure;

const SIGNED_OUT: Failure = { ok: false, error: "You're signed out. Sign in again, then try once more." };
const UNREACHABLE = "We couldn't reach Facebook right now. Try again in a minute.";

async function attempt<T extends { ok: true }>(work: () => Promise<T | Failure>): Promise<T | Failure> {
  try {
    const result = await work();
    revalidatePath("/", "layout");
    return result;
  } catch (cause) {
    // Only the type. GraphError has no token or personal data in it, but other errors might.
    console.error("Facebook request failed:", cause instanceof Error ? cause.name : "unknown error");
    return { ok: false, error: UNREACHABLE };
  }
}

/** The browser then opens the address. A redirect from here isn't needed, and the policy on forms would block it. */
export async function startFacebookLoginAction(): Promise<{ ok: true; url: string } | Failure> {
  const session = await getSessionHash();
  if (!session) return SIGNED_OUT;
  if (!isConfigured() || !canEncrypt())
    return { ok: false, error: "Facebook isn't set up on the server. Check the META_ settings and TOKEN_ENCRYPTION_KEY." };
  return attempt<{ ok: true; url: string }>(async () => ({ ok: true, url: await connection.startLogin(db(), session) }));
}

const PageRequest = z.object({ pageId: z.string().regex(/^\d{1,32}$/) });

export async function choosePageAction(request: unknown): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  const parsed = PageRequest.safeParse(request);
  if (!parsed.success) return { ok: false, error: "Choose a Page." };
  return attempt<{ ok: true; goTo?: string }>(async () => {
    const refusal = await connection.choosePage(db(), parsed.data.pageId);
    if (refusal === "expired") return { ok: false, error: "This took too long. Connect Facebook again." };
    if (refusal === "unavailable") return { ok: false, error: "You can't post to this Page from this app. Choose another one, or connect again." };
    return { ok: true, goTo: "/settings?facebook=connected" };
  });
}

export async function checkFacebookAction(): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  return attempt<{ ok: true; goTo?: string }>(async () => ({
    ok: true,
    goTo: (await connection.checkConnection(db())) ? "/settings?facebook=works" : "/settings?facebook=refused",
  }));
}

export async function disconnectFacebookAction(): Promise<Result> {
  if (!(await getAdmin())) return SIGNED_OUT;
  return attempt<{ ok: true; goTo?: string }>(async () => ({
    ok: true,
    goTo: (await connection.disconnect(db())) ? "/settings?facebook=disconnected" : "/settings?facebook=unconfirmed",
  }));
}
