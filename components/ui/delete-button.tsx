"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";

type Result = { ok: true } | { ok: false; error: string };

/** Asks first, then runs a server action with the item's id. */
export function DeleteButton({
  id,
  title,
  noun,
  action,
  goTo,
}: {
  id: string;
  title: string;
  /** What is deleted, as in "Delete content". */
  noun: string;
  action: (request: { id: string }) => Promise<Result>;
  /** Where to go afterwards, when the current page is about the deleted item. */
  goTo?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const router = useRouter();
  const [error, setError] = useState("");
  const [deleting, startDeleting] = useTransition();

  // Next.js keeps a page after leaving it, so close the dialog on the way out.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);

  function confirm() {
    setError("");
    startDeleting(async () => {
      let result: Result;
      try {
        result = await action({ id });
      } catch {
        result = { ok: false, error: "We couldn't reach the server. Check your connection, then try again." };
      }
      if (!result.ok) return setError(result.error);
      // Replaced, so the back button doesn't lead to the deleted page.
      if (goTo) router.replace(goTo);
    });
  }

  return (
    <>
      <button
        type="button"
        className={buttonClass("secondary")}
        aria-label={goTo ? undefined : `Delete ${title}`}
        onClick={() => {
          setError("");
          ref.current?.showModal();
        }}
      >
        Delete
      </button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border bg-cornsilk p-6 text-left text-forest backdrop:bg-forest/60"
      >
        <h2 id={titleId} className="text-xl font-bold wrap-anywhere">
          Delete “{title}”?
        </h2>
        <p className="mt-2 text-sm leading-relaxed">This can&apos;t be undone.</p>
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
          <button type="button" disabled={deleting} className={buttonClass()} onClick={confirm}>
            {deleting ? "Deleting…" : `Delete ${noun}`}
          </button>
        </div>
      </dialog>
    </>
  );
}
