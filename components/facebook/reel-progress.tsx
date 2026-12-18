"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { buttonClass } from "@/components/ui/button";
import { advanceReelAction, stopReelAction } from "@/server/facebook/publish-actions";

/** Facebook usually needs about a minute. Asking stops after this, and the admin can ask again. */
const KEEP_ASKING = 10 * 60_000;
const EVERY = 3_000;

const STEPS = {
  uploading: "Facebook is fetching the video.",
  processing: "Facebook is processing the video.",
};

/** Follows a Reel on its way to Facebook, and refreshes the page once it's there. */
export function ReelProgress({ attemptId, step, later }: { attemptId: string; step: "UPLOADING" | "PROCESSING"; later: boolean }) {
  const router = useRouter();
  const [now, setNow] = useState<keyof typeof STEPS>(step === "UPLOADING" ? "uploading" : "processing");
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(true);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!asking) return;
    let stopped = false;
    const started = Date.now();
    async function next() {
      if (stopped) return;
      if (Date.now() - started > KEEP_ASKING) return setAsking(false);
      const answer = await advanceReelAction({ attemptId }).catch(() => ({ step: "processing" as const }));
      if (stopped) return;
      if ("error" in answer) {
        setError(answer.error);
        setAsking(false);
        router.refresh();
        return;
      }
      if (answer.step === "done") return router.refresh();
      setNow(answer.step);
      setTimeout(next, EVERY);
    }
    const first = setTimeout(next, 500);
    return () => {
      stopped = true;
      clearTimeout(first);
    };
  }, [attemptId, asking, round, router]);

  return (
    <div className="grid gap-3">
      <p role="status">
        {later ? "Scheduling the Reel." : "Publishing the Reel."} {STEPS[now]}{" "}
        {asking ? "This page updates by itself, usually within a minute." : "Facebook is taking longer than usual."}
      </p>
      {error && (
        <p role="alert" className="font-semibold">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!asking && (
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={() => {
              setError(null);
              setAsking(true);
              setRound((r) => r + 1);
            }}
          >
            Check again
          </button>
        )}
        <ConfirmButton
          label="Stop"
          title="Stop sending this Reel?"
          confirmLabel="Stop it"
          busyLabel="Stopping…"
          variant="secondary"
          action={stopReelAction}
          request={{ attemptId }}
        >
          The video is deleted from Facebook, even if it was just published there. The item stays Approved, so you can send it
          again.
        </ConfirmButton>
      </div>
    </div>
  );
}
