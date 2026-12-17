"use client";

import { Eye, EyeOff, Info, LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { inputClass, labelClass } from "@/components/ui/field";

const ICON = "pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2";

/** Layout only. Real sign-in arrives in Phase 3, so nothing typed here is sent. */
export function LoginForm() {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState<"none" | "preview" | "forgot">("none");

  return (
    <form
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        setMessage("preview");
      }}
      className="mt-8 grid gap-5"
    >
      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <div className="relative">
          <Mail aria-hidden className={ICON} />
          <input id="email" type="email" autoComplete="username" required className={`${inputClass} min-h-13 pl-12!`} />
        </div>
      </div>
      <div>
        <label htmlFor="password" className={labelClass}>
          Password
        </label>
        <div className="relative">
          <LockKeyhole aria-hidden className={ICON} />
          <input
            id="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            className={`${inputClass} min-h-13 px-12!`}
          />
          <button
            type="button"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible((v) => !v)}
            className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-lg"
          >
            {visible ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" className="check" />
          Remember me
        </label>
        <button type="button" onClick={() => setMessage("forgot")} className="min-h-11 rounded-lg font-semibold text-olive hover:underline">
          Forgot password?
        </button>
      </div>
      <button type="submit" className={`${buttonClass()} min-h-13 text-base!`}>
        Sign in
      </button>
      <div role="status">
        {message !== "none" && (
          <div className="flex gap-2 rounded-xl bg-clay/30 p-3 text-sm font-medium">
            <Info aria-hidden className="size-5 shrink-0" />
            {message === "preview" ? (
              <p>
                Sign-in isn&apos;t connected yet, and nothing was sent.{" "}
                <Link href="/" className="font-semibold underline">
                  Open the preview
                </Link>
              </p>
            ) : (
              <p>Password reset isn&apos;t available yet. It arrives together with sign-in.</p>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
