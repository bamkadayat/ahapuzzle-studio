"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { refreshAnalyticsAction, type AnalyticsAnswer } from "@/server/facebook/publish-actions";

/** A page shows a few posts' new numbers at a time; it asks again for the rest, up to this many times. */
const ROUNDS = 5;

const PROBLEMS: Record<Extract<AnalyticsAnswer, { problem: string }>["problem"], string> = {
  "not-connected": "Facebook isn't connected, so the numbers can't be updated.",
  permissions: "Facebook didn't allow Studio to read the numbers. In Settings, select Change Page and allow every permission.",
  refused: "Facebook no longer accepts the connection. Connect again in Settings.",
  failed: "The numbers couldn't be updated right now. Try again in a minute.",
};

/** Updates the numbers from Facebook when the page opens, and on request. */
export function AnalyticsRefresh() {
  const router = useRouter();
  const [state, setState] = useState<"working" | "done" | AnalyticsAnswer>("working");

  const update = useCallback(
    async (force: boolean) => {
      setState("working");
      let changed = false;
      for (let round = 0; round < ROUNDS; round++) {
        const answer = await refreshAnalyticsAction({ force }).catch((): AnalyticsAnswer => ({ problem: "failed" }));
        if ("problem" in answer) return setState(answer);
        changed ||= answer.updated > 0;
        if (!answer.more) break;
      }
      if (changed) router.refresh();
      setState("done");
    },
    [router],
  );

  useEffect(() => {
    // The first look on opening the page, from outside React's render.
    const id = setTimeout(() => void update(false), 0);
    return () => clearTimeout(id);
  }, [update]);

  const problem = typeof state === "object" && "problem" in state ? state.problem : null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
      <p role="status" className="min-w-0 flex-1">
        {state === "working" && "Updating the numbers from Facebook…"}
        {state === "done" && "Numbers from Facebook. Each post is updated at most once an hour."}
        {problem && (
          <>
            {PROBLEMS[problem]}{" "}
            {problem !== "failed" && (
              <Link href="/settings" className="font-semibold underline">
                Open Settings
              </Link>
            )}
          </>
        )}
      </p>
      <button type="button" className={buttonClass("secondary")} disabled={state === "working"} onClick={() => void update(true)}>
        Update now
      </button>
    </div>
  );
}
