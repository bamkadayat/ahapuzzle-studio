"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { choosePageAction } from "@/server/facebook/actions";

/** Nothing is selected at first, so the Page is always a deliberate choice. */
export function PageChooser({ pages }: { pages: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pageId, setPageId] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError("");
          try {
            const result = await choosePageAction({ pageId });
            if (!result.ok) setError(result.error);
            else if (result.goTo) router.replace(result.goTo);
          } catch {
            setError("We couldn't reach the server. Check your connection, then try again.");
          }
        });
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Where should posts be published?</legend>
        {pages.map((page) => (
          <label key={page.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-olive/10">
            <input type="radio" name="page" required checked={pageId === page.id} onChange={() => setPageId(page.id)} className="radio" />
            <span className="min-w-0 wrap-anywhere">{page.name}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" disabled={busy || !pageId} className={`${buttonClass()} mt-3`}>
        {busy ? "Saving…" : "Use this Page"}
      </button>
      <div role="alert">{error && <p className="mt-3 text-sm font-medium">{error}</p>}</div>
    </form>
  );
}
