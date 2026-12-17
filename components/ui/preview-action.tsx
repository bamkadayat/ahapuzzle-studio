"use client";

import { Info } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { buttonClass, type ButtonVariant } from "./button";

/**
 * Stands in for an action that a later phase adds. It shows the confirmation,
 * then says plainly that nothing happened.
 */
export function PreviewAction({
  label,
  title,
  children,
  confirmLabel = label,
  variant = "primary",
}: {
  label: ReactNode;
  title: string;
  children: ReactNode;
  confirmLabel?: ReactNode;
  variant?: ButtonVariant;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [done, setDone] = useState(false);

  return (
    <>
      <button
        type="button"
        className={buttonClass(variant)}
        onClick={() => {
          setDone(false);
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
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        <div className="mt-2 text-sm leading-relaxed">{children}</div>
        <div role="status">
          {done && (
            <p className="mt-4 flex gap-2 rounded-xl bg-clay/30 p-3 text-sm font-medium">
              <Info aria-hidden className="size-5 shrink-0" />
              This isn&apos;t available yet. Nothing was changed.
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className={buttonClass("secondary")} onClick={() => ref.current?.close()}>
            {done ? "Close" : "Cancel"}
          </button>
          {!done && (
            <button type="button" className={buttonClass()} onClick={() => setDone(true)}>
              {confirmLabel}
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
