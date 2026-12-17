"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass, labelClass } from "@/components/ui/field";
import { previewImportAction, saveImportAction } from "@/server/import/actions";
import type { PreviewItem } from "@/server/import/service";
import { ImportItem } from "./import-item";

const UNREACHABLE = "We couldn't reach the server. Check your connection, then try again.";

export function ImportForm() {
  const [text, setText] = useState("");
  const [items, setItems] = useState<PreviewItem[] | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ id: string; title: string }[] | null>(null);
  const [checking, startChecking] = useTransition();
  const [saving, startSaving] = useTransition();
  // The same key for the same choice, so sending it twice can't save it twice.
  const key = useRef("");
  const done = useRef(false);

  // Next.js keeps this page hidden after leaving it. A paste that isn't saved
  // yet should still be there on return, but a finished import shouldn't.
  useLayoutEffect(
    () => () => {
      if (!done.current) return;
      done.current = false;
      setSaved(null);
    },
    [],
  );

  function choose(next: ReadonlySet<number>) {
    key.current = crypto.randomUUID();
    setChosen(next);
  }

  function check() {
    setError("");
    startChecking(async () => {
      const result = await previewImportAction({ text }).catch(() => ({ ok: false as const, error: UNREACHABLE }));
      if (!result.ok) {
        setItems(null);
        return setError(result.error);
      }
      setItems(result.items);
      // Duplicates are never chosen for you.
      choose(new Set(result.items.filter((i) => i.content && !i.duplicate).map((i) => i.position)));
    });
  }

  function save() {
    if (!items) return;
    setError("");
    const picked = items.filter((i) => chosen.has(i.position));
    startSaving(async () => {
      const choices = picked.map((i) => ({ position: i.position, duplicateOk: i.duplicate !== null }));
      const result = await saveImportAction({ importKey: key.current, text, choices }).catch(() => ({ ok: false as const, error: UNREACHABLE }));
      if (!result.ok) return setError(result.error);
      done.current = true;
      setSaved(result.ids.map((id, i) => ({ id, title: picked[i]?.title ?? "Draft" })));
      setItems(null);
      setText("");
    });
  }

  if (saved)
    return (
      <Card title={saved.length === 1 ? "1 draft saved" : `${saved.length} drafts saved`}>
        <p role="status" className="flex gap-2 text-sm font-medium">
          <CircleCheck aria-hidden className="size-5 shrink-0 text-olive" /> Open each draft to check it, add its image and send it for review.
        </p>
        <ul className="mt-3 divide-y">
          {saved.map(({ id, title }) => (
            <li key={id}>
              <Link href={`/content/${id}`} className="block py-2.5 text-sm font-semibold wrap-anywhere text-olive hover:underline">
                {title}
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setSaved(null)} className={`${buttonClass("secondary")} mt-4`}>
          Import more
        </button>
      </Card>
    );

  const broken = items?.filter((i) => !i.content).length ?? 0;
  return (
    <>
      <Card title="Paste the block">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <label htmlFor="import-text" className={labelClass}>
            Text from ChatGPT
          </label>
          <textarea
            id="import-text"
            required
            rows={8}
            spellCheck={false}
            value={text}
            readOnly={checking || saving}
            onChange={(e) => {
              setText(e.target.value);
              // The list must always match the text.
              setItems(null);
              setError("");
            }}
            className={`${inputClass} font-mono text-xs`}
          />
          <button type="submit" disabled={checking || saving} className={`${buttonClass(items ? "secondary" : "primary")} mt-3`}>
            {checking ? "Checking…" : items ? "Check again" : "Check"}
          </button>
        </form>
      </Card>

      {items && (
        <section aria-labelledby="import-items">
          <h2 id="import-items" className="text-lg font-bold">
            {items.length === 1 ? "1 item found" : `${items.length} items found`}
          </h2>
          <p role="status" className="mt-1 text-sm">
            Nothing is saved yet. Choose what to keep.
            {broken > 0 && ` ${broken} ${broken === 1 ? "item has" : "items have"} a problem and can't be saved.`}
          </p>
          <ul className="mt-4 grid gap-4">
            {items.map((item) => (
              <ImportItem
                key={item.position}
                item={item}
                checked={chosen.has(item.position)}
                disabled={saving}
                onChange={(checked) => {
                  const next = new Set(chosen);
                  if (checked) next.add(item.position);
                  else next.delete(item.position);
                  choose(next);
                }}
              />
            ))}
          </ul>
        </section>
      )}

      <div role="alert" className="empty:hidden">
        {error && (
          <p className="flex gap-2 rounded-xl border border-copper p-3 text-sm font-medium">
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" />
            {error}
          </p>
        )}
      </div>
      {items && (
        <div>
          <button type="button" onClick={save} disabled={saving || checking || !chosen.size} className={buttonClass()}>
            {saving ? "Saving…" : chosen.size === 1 ? "Save 1 draft" : `Save ${chosen.size} drafts`}
          </button>
        </div>
      )}
    </>
  );
}
