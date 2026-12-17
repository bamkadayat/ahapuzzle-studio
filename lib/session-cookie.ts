const production = process.env.NODE_ENV === "production";

/** The `__Host-` prefix makes browsers refuse the cookie unless it is secure and tied to this exact host. */
export const SESSION_COOKIE = production ? "__Host-ahapuzzle_session" : "ahapuzzle_session";

export const SESSION_COOKIE_OPTIONS = { httpOnly: true, secure: production, sameSite: "lax", path: "/" } as const;
