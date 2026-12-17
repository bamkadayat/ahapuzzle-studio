"use server";

import { createHmac } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/session-cookie";
import { db } from "@/server/data/db";
import { MAX_PASSWORD_LENGTH } from "./password.mjs";
import { signIn } from "./service";

export type SignInState = { error?: string; email?: string };

const Credentials = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  remember: z.literal("on").nullable(),
});

const SIGN_IN_ERROR = {
  invalid: "The email or password is incorrect. After 5 wrong tries, this email is blocked for 5 hours.",
  locked: "Too many wrong passwords. This email is blocked for 5 hours.",
  limited: "Too many attempts. Wait 15 minutes, then try again.",
} as const;

/** Keyed with a server secret, so the stored value can't be turned back into the original. */
function keyed(kind: "email" | "address", value: string): string {
  return createHmac("sha256", process.env.TURSO_AUTH_TOKEN ?? "").update(`${kind}:${value}`).digest("hex");
}

async function clientKey(): Promise<string> {
  // The header must be one the host sets itself. Otherwise visitors could fake their address.
  const header = process.env.CLIENT_IP_HEADER || "x-forwarded-for";
  const address = (await headers()).get(header)?.split(",")[0].trim() || "unknown";
  return keyed("address", address);
}

export async function signInAction(_previous: SignInState, form: FormData): Promise<SignInState> {
  const typed = form.get("email");
  const email = typeof typed === "string" ? typed.slice(0, 254) : "";
  const parsed = Credentials.safeParse({ email: typed, password: form.get("password"), remember: form.get("remember") });
  if (!parsed.success) return { email, error: "Enter your email and password." };

  let result;
  try {
    const { remember, ...credentials } = parsed.data;
    result = await signIn(db(), {
      ...credentials,
      remember: remember === "on",
      emailKey: keyed("email", credentials.email),
      clientKey: await clientKey(),
    });
  } catch (error) {
    console.error("Sign-in failed:", error instanceof Error ? error.name : "unknown error");
    return { email, error: "We couldn't sign you in right now. Try again in a minute." };
  }
  if (!result.ok) return { email, error: SIGN_IN_ERROR[result.reason] };

  (await cookies()).set(SESSION_COOKIE, result.token, {
    ...SESSION_COOKIE_OPTIONS,
    // Without "Remember me", the cookie ends when the browser closes.
    expires: parsed.data.remember ? result.expiresAt : undefined,
  });
  redirect("/");
}
