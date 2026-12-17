"use client";

import { Info, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass, labelClass } from "@/components/ui/field";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  PUZZLE_TYPES,
  PUZZLE_TYPE_LABEL,
  type Content,
  type ContentOption,
  type MediaAsset,
} from "@/lib/domain";
import { Artwork } from "./artwork";

type Draft = Pick<
  Content,
  "title" | "category" | "type" | "question" | "answer" | "explanation" | "difficulty" | "caption"
> & { hashtags: string; mediaId: string; options: ContentOption[] };

const MAX_OPTIONS = 6;
const MIN_OPTIONS = 2;

function toDraft(source?: Content, copy = false): Draft {
  return {
    title: source ? (copy ? `${source.title} (copy)` : source.title) : "",
    category: source?.category ?? "VISUAL",
    type: source?.type ?? "MULTIPLE_CHOICE",
    question: source?.question ?? "",
    answer: source?.answer ?? "",
    explanation: source?.explanation ?? "",
    difficulty: source?.difficulty ?? "EASY",
    caption: source?.caption ?? "",
    hashtags: source?.hashtags.join(" ") ?? "#AhaPuzzle",
    mediaId: source?.media?.id ?? "",
    options: source?.options.length
      ? source.options
      : [
          { text: "", isCorrect: true },
          { text: "", isCorrect: false },
        ],
  };
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children(id)}
    </div>
  );
}

export function ContentEditor({
  source,
  copy = false,
  media,
  cancelHref,
}: {
  source?: Content;
  copy?: boolean;
  media: MediaAsset[];
  cancelHref: string;
}) {
  const [draft, setDraft] = useState(() => toDraft(source, copy));
  const [submitted, setSubmitted] = useState(false);
  const optionsName = useId();

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setSubmitted(false);
    setDraft((d) => ({ ...d, [key]: value }));
  }
  const text = (key: "title" | "question" | "answer" | "explanation" | "caption" | "hashtags") => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
    className: inputClass,
  });
  const asset = media.find((m) => m.id === draft.mediaId) ?? null;

  return (
    <form
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted(true);
      }}
      className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <div className="grid gap-5">
        <Card title="Puzzle">
          <div className="grid gap-4">
            <Field label="Title">{(id) => <input id={id} required maxLength={120} {...text("title")} />}</Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Category">
                {(id) => (
                  <select id={id} value={draft.category} onChange={(e) => set("category", e.target.value as Draft["category"])} className={inputClass}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABEL[c]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Type">
                {(id) => (
                  <select id={id} value={draft.type} onChange={(e) => set("type", e.target.value as Draft["type"])} className={inputClass}>
                    {PUZZLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {PUZZLE_TYPE_LABEL[t]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Difficulty">
                {(id) => (
                  <select id={id} value={draft.difficulty} onChange={(e) => set("difficulty", e.target.value as Draft["difficulty"])} className={inputClass}>
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {DIFFICULTY_LABEL[d]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            <Field label="Question">{(id) => <textarea id={id} rows={3} maxLength={500} {...text("question")} />}</Field>

            {draft.type === "MULTIPLE_CHOICE" && (
              <fieldset>
                <legend className={labelClass}>Options (select the correct one)</legend>
                <ul className="space-y-2">
                  {draft.options.map((option, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <label className="grid size-11 shrink-0 place-items-center">
                        <span className="sr-only">Option {i + 1} is correct</span>
                        <input
                          type="radio"
                          name={optionsName}
                          checked={option.isCorrect}
                          onChange={() => set("options", draft.options.map((o, j) => ({ ...o, isCorrect: i === j })))}
                          className="radio"
                        />
                      </label>
                      <input
                        aria-label={`Option ${i + 1}`}
                        value={option.text}
                        maxLength={120}
                        onChange={(e) =>
                          set("options", draft.options.map((o, j) => (i === j ? { ...o, text: e.target.value } : o)))
                        }
                        className={inputClass}
                      />
                      <button
                        type="button"
                        aria-label={`Remove option ${i + 1}`}
                        disabled={draft.options.length <= MIN_OPTIONS}
                        onClick={() => {
                          const rest = draft.options.filter((_, j) => j !== i);
                          set("options", rest.some((o) => o.isCorrect) ? rest : rest.map((o, j) => ({ ...o, isCorrect: j === 0 })));
                        }}
                        className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-olive/15 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 aria-hidden className="size-5" />
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={draft.options.length >= MAX_OPTIONS}
                  onClick={() => set("options", [...draft.options, { text: "", isCorrect: false }])}
                  className={`${buttonClass("quiet")} mt-2`}
                >
                  <Plus aria-hidden className="size-4" /> Add option
                </button>
              </fieldset>
            )}

            <Field label="Answer">{(id) => <input id={id} maxLength={300} {...text("answer")} />}</Field>
            <Field label="Explanation">{(id) => <textarea id={id} rows={3} maxLength={1000} {...text("explanation")} />}</Field>
          </div>
        </Card>
        <Card title="Post">
          <div className="grid gap-4">
            <Field label="Caption">{(id) => <textarea id={id} rows={5} maxLength={2200} {...text("caption")} />}</Field>
            <Field label="Hashtags (separate with spaces)">{(id) => <input id={id} maxLength={300} {...text("hashtags")} />}</Field>
            <Field label="Image">
              {(id) => (
                <select id={id} value={draft.mediaId} onChange={(e) => set("mediaId", e.target.value)} className={inputClass}>
                  <option value="">No image</option>
                  {media.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fileName}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:sticky xl:top-24">
        <Card title="Post preview">
          <Artwork media={asset} alt={asset ? "Selected image" : ""} className="aspect-3/2 w-full" />
          <p className="mt-4 text-sm wrap-anywhere whitespace-pre-line">{draft.caption || "Your caption will appear here."}</p>
          <p className="mt-2 text-sm font-semibold wrap-anywhere text-olive">{draft.hashtags}</p>
        </Card>
        <div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={buttonClass()}>
              Save draft
            </button>
            <Link href={cancelHref} className={buttonClass("secondary")}>
              Cancel
            </Link>
          </div>
          <div role="status">
            {submitted && (
              <p className="mt-4 flex gap-2 rounded-xl bg-clay/30 p-3 text-sm font-medium">
                <Info aria-hidden className="size-5 shrink-0" />
                This is a preview with sample data. Your draft was not saved.
              </p>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
