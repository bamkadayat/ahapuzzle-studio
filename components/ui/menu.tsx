"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** A small disclosure menu of links. Closes on Escape, outside click and focus leaving. */
export function Menu({
  label,
  trigger,
  triggerClassName,
  items,
  children,
}: {
  label: string;
  trigger: ReactNode;
  triggerClassName: string;
  items: { label: string; href: string }[];
  /** Extra rows, such as a form button. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        className={triggerClassName}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger}
      </button>
      {open && (
        <ul className="absolute top-full right-0 z-30 mt-1 min-w-40 rounded-xl border border-forest/25 bg-cornsilk p-1 text-forest shadow-sm">
          {items.map((item) => (
            <li key={item.label}>
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex min-h-10 items-center rounded-lg px-3 text-sm font-medium hover:bg-olive/15 focus-visible:outline-olive!"
              >
                {item.label}
              </Link>
            </li>
          ))}
          {children && <li>{children}</li>}
        </ul>
      )}
    </div>
  );
}
