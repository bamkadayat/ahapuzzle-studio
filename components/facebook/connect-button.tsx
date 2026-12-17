"use client";

import { useState, useTransition } from "react";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";
import { startFacebookLoginAction } from "@/server/facebook/actions";

export function ConnectButton({ label, variant = "primary" }: { label: string; variant?: ButtonVariant }) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        className={buttonClass(variant)}
        onClick={() =>
          start(async () => {
            setError("");
            try {
              const result = await startFacebookLoginAction();
              if (result.ok) window.location.assign(result.url);
              else setError(result.error);
            } catch {
              setError("We couldn't reach the server. Check your connection, then try again.");
            }
          })
        }
      >
        {busy ? "Opening Facebook…" : label}
      </button>
      <div role="alert">{error && <p className="mt-3 text-sm font-medium">{error}</p>}</div>
    </div>
  );
}
