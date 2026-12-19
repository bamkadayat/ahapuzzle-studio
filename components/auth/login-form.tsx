"use client";

import { Eye, EyeOff, Info, LockKeyhole, Mail, TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { inputClass, labelClass } from "@/components/ui/field";
import { signInAction } from "@/server/auth/actions";

const ICON = "pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2";

export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, {});
  const [visible, setVisible] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  return (
    <form action={action} className="mt-8 grid gap-5 text-base">
      <div role="alert">
        {state.error && !pending && (
          <p className="flex gap-2 rounded-xl border border-copper p-3 font-semibold">
            <TriangleAlert aria-hidden className="size-5 shrink-0" />
            {state.error}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="email" className={`${labelClass} text-base!`}>
          Email
        </label>
        <div className="relative">
          <Mail aria-hidden className={ICON} />
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
            placeholder="Enter your email"
            defaultValue={state.email}
            className={`${inputClass} min-h-13 pl-12! sm:text-base!`}
          />
        </div>
      </div>
      <div>
        <label htmlFor="password" className={`${labelClass} text-base!`}>
          Password
        </label>
        <div className="relative">
          <LockKeyhole aria-hidden className={ICON} />
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            maxLength={200}
            placeholder="Enter your password"
            className={`${inputClass} min-h-13 px-12! sm:text-base!`}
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
      <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" name="remember" className="check" />
          Remember me
        </label>
        <button
          type="button"
          aria-expanded={showHelp}
          onClick={() => setShowHelp((v) => !v)}
          className="min-h-11 rounded-lg font-semibold text-olive hover:underline"
        >
          Forgot password?
        </button>
      </div>
      {showHelp && (
        <p className="flex gap-2 rounded-xl bg-clay/30 p-3 font-medium">
          <Info aria-hidden className="size-5 shrink-0" />
          <span>
            Run <code className="font-bold">pnpm admin:setup</code> in the project folder to set a new password.
          </span>
        </p>
      )}
      <button type="submit" disabled={pending} className={`${buttonClass()} min-h-13 text-base!`}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
