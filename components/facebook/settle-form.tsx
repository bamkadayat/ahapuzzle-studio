"use client";

import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { inputClass, labelClass } from "@/components/ui/field";
import { settleAction } from "@/server/facebook/publish-actions";

/** After an unclear result, the admin says what is on the Page. */
export function SettleForm({ attemptId, pageName }: { attemptId: string; pageName: string }) {
  const router = useRouter();
  const id = useId();
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <div className="grid gap-4 text-sm">
      <p className="flex gap-2 rounded-xl border border-copper p-3 font-medium">
        <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" />
        Facebook didn&apos;t answer in time, so this may or may not be on {pageName}. Open the Page and look for it. Nothing is
        retried by itself.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setError("");
            const result = await settleAction({ attemptId, link }).catch(() => ({ ok: false as const, error: "We couldn't reach the server. Try again." }));
            if (result.ok) router.refresh();
            else setError(result.error);
          });
        }}
      >
        <label htmlFor={id} className={labelClass}>
          If it is there, paste the link of the post
        </label>
        <input id={id} type="url" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.facebook.com/…" className={inputClass} />
        <button type="submit" disabled={busy} className={`${buttonClass()} mt-3`}>
          {busy ? "Saving…" : "It's on the Page"}
        </button>
        <div role="alert">{error && <p className="mt-3 font-medium">{error}</p>}</div>
      </form>
      <div>
        <ConfirmButton
          label="It isn't on the Page"
          title="Is it really not on the Page?"
          variant="secondary"
          action={settleAction}
          request={{ attemptId, link: null }}
        >
          Check the Page once more, including its photos. Afterwards you can publish it again, and if it was posted after all, it
          would appear twice.
        </ConfirmButton>
      </div>
    </div>
  );
}
