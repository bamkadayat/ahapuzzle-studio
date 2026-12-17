import { z } from "zod";
import { getSessionHash } from "@/server/auth/session";
import { db } from "@/server/data/db";
import { finishLogin, claimState } from "@/server/facebook/connection";

const Query = z.object({ state: z.string().min(20).max(200), code: z.string().min(1).max(2000).optional() });

// Relative, so a forged Host header can't send the admin somewhere else.
const back = (notice: string) =>
  new Response(null, { status: 303, headers: { Location: `/settings?facebook=${notice}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

/** Facebook sends the admin back here. Nothing is trusted until the state matches. */
export async function GET(request: Request): Promise<Response> {
  const session = await getSessionHash();
  if (!session) return new Response(null, { status: 303, headers: { Location: "/login" } });

  const query = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  try {
    if (!query.success || !(await claimState(db(), query.data.state, session))) return back("invalid");
    // Without a code, the admin chose "Cancel" on Facebook.
    if (!query.data.code) return back("cancelled");
    return back((await finishLogin(db(), query.data.code)) ?? "choose");
  } catch (error) {
    console.error("Facebook login failed:", error instanceof Error ? error.name : "unknown error");
    return back("failed");
  }
}
