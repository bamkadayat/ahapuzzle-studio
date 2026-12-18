"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";

/** `goTo` lets the server choose the next page, for example to show a notice there. */
type Result = { ok: true; goTo?: string } | { ok: false; error: string };

/** Asks first, then runs a server action. Shows the reason if the server refuses. */
export function ConfirmButton<Request>({
  label,
  accessibleLabel,
  title,
  children,
  confirmLabel = label,
  busyLabel = "Saving…",
  variant = "primary",
  triggerClassName,
  action,
  request,
  readRequest,
  goTo,
}: {
  label: string;
  /** For a button that repeats in a list, such as "Delete cat.png". */
  accessibleLabel?: string;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  busyLabel?: string;
  variant?: ButtonVariant;
  /** Replaces the button look, for example to sit in a menu. */
  triggerClassName?: string;
  action: (request: Request) => Promise<Result>;
  request?: Request;
  /** For a dialog with its own fields: builds the request from them when confirmed. */
  readRequest?: (dialog: HTMLDialogElement) => Request;
  /** Where to go afterwards, when the current page is about a deleted item. */
  goTo?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, startAction] = useTransition();

  // Next.js keeps a page after leaving it, so close the dialog on the way out.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);

  function confirm() {
    setError("");
    startAction(async () => {
      let result: Result;
      try {
        result = await action(readRequest ? readRequest(ref.current!) : (request as Request));
      } catch {
        result = { ok: false, error: "We couldn't reach the server. Check your connection, then try again." };
      }
      if (!result.ok) return setError(result.error);
      // Replaced, so the back button doesn't lead to the deleted page.
      const next = result.goTo ?? goTo;
      if (next) router.replace(next);
      ref.current?.close();
    });
  }

  return (
    <>
      <button
        type="button"
        className={triggerClassName ?? buttonClass(variant)}
        aria-label={accessibleLabel}
        onClick={() => {
          setError("");
          ref.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border bg-cornsilk p-6 text-left text-forest backdrop:bg-forest/60"
      >
        <h2 id={titleId} className="text-xl font-bold wrap-anywhere">
          {title}
        </h2>
        <div className="mt-2 text-sm leading-relaxed">{children}</div>
        <div role="alert">
          {error && (
            <p className="mt-4 flex gap-2 rounded-xl border border-copper p-3 text-sm font-medium">
              <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" />
              {error}
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className={buttonClass("secondary")} onClick={() => ref.current?.close()}>
            Cancel
          </button>
          <button type="button" disabled={busy} className={buttonClass()} onClick={confirm}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
