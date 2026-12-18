"use client";

import { Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass, labelClass } from "@/components/ui/field";
import { ImagePicker } from "@/components/media/image-picker";
import { VideoField } from "@/components/media/video-field";
import type { ImageRef } from "@/lib/images";
import { LIMITS, MAX_OPTIONS, MIN_OPTIONS } from "@/lib/content-limits";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  FORMATS,
  FORMAT_LABEL,
  LANGUAGES,
  LANGUAGE_LABEL,
  PUZZLE_TYPES,
  PUZZLE_TYPE_LABEL,
  type Content,
  type ContentOption,
  type ReelScript,
} from "@/lib/domain";
import { createContentAction, updateContentAction, type SaveResult } from "@/server/content/actions";
import { Field, FieldError } from "./form-field";
import { ScriptFields } from "./script-fields";
import { LargeImage } from "./thumbnail";

type Draft = Pick<
  Content,
  "title" | "category" | "type" | "question" | "answer" | "explanation" | "difficulty" | "caption" | "hashtags" | "options" | "image" | "video" | "format" | "language"
> & { script: ReelScript };

function toDraft(source?: Content, copy = false, image: ImageRef | null = null): Draft {
  return {
    title: source ? (copy ? `${source.title.slice(0, LIMITS.title - 7)} (copy)` : source.title) : "",
    format: source?.format ?? "POST",
    language: source?.language ?? "EN",
    script: source?.script ?? { hook: "", scenes: [] },
    category: source?.category ?? "VISUAL",
    type: source?.type ?? "MULTIPLE_CHOICE",
    question: source?.question ?? "",
    answer: source?.answer ?? "",
    explanation: source?.explanation ?? "",
    difficulty: source?.difficulty ?? "EASY",
    caption: source?.caption ?? "",
    hashtags: source?.hashtags ?? "#AhaPuzzle",
    options: padOptions(source?.options ?? []),
    image: source?.image ?? image,
    video: source?.video ?? null,
  };
}

/** A saved draft can have fewer options than the form shows. */
function padOptions(options: ContentOption[]): ContentOption[] {
  const missing = Math.max(0, MIN_OPTIONS - options.length);
  const padded = [...options, ...Array.from({ length: missing }, () => ({ text: "", isCorrect: false }))];
  return padded.some((o) => o.isCorrect) ? padded : padded.map((o, i) => ({ ...o, isCorrect: i === 0 }));
}

export function ContentEditor({
  source,
  copy = false,
  image,
  choices,
  cancelHref,
}: {
  source?: Content;
  copy?: boolean;
  /** Chosen in the library for a new item. */
  image?: ImageRef | null;
  choices: ImageRef[];
  cancelHref: string;
}) {
  const [draft, setDraft] = useState(() => toDraft(source, copy, image));
  const [problem, setProblem] = useState<Extract<SaveResult, { ok: false }> | null>(null);
  const [saving, startSaving] = useTransition();
  const saved = useRef(false);
  const router = useRouter();
  const optionsName = useId();
  const isNew = !source || copy;

  // Next.js keeps this page hidden after leaving it. Unsaved text should still
  // be there on return, but a saved one shouldn't fill the next new item.
  useLayoutEffect(
    () => () => {
      if (!saved.current) return;
      saved.current = false;
      setDraft(toDraft(source, copy, image));
    },
    [source, copy, image],
  );

  function save() {
    setProblem(null);
    const { image: chosen, video, ...fields } = draft;
    const content = { ...fields, imageId: chosen?.id ?? null, videoId: video?.id ?? null };
    startSaving(async () => {
      let result: SaveResult;
      try {
        result = isNew
          ? await createContentAction({ content })
          : await updateContentAction({ id: source.id, version: source.updatedAt, content });
      } catch {
        result = { ok: false, error: "We couldn't reach the server. Check your connection, then try again." };
      }
      if (!result.ok) return setProblem(result);
      saved.current = true;
      router.push(`/content/${result.id}`);
    });
  }

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  const text = (key: "title" | "question" | "answer" | "explanation" | "caption" | "hashtags") => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
    maxLength: LIMITS[key],
    className: inputClass,
  });

  return (
    <form
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <div className="grid gap-5">
        <Card title="Puzzle">
          <div className="grid gap-4">
            <Field label="Title" error={problem?.fields?.title}>{(control) => <input {...control} required {...text("title")} />}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Language">
                {(control) => (
                  <select {...control} value={draft.language} onChange={(e) => set("language", e.target.value as Draft["language"])} className={inputClass}>
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {LANGUAGE_LABEL[l]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Format">
                {(control) => (
                  <select {...control} value={draft.format} onChange={(e) => set("format", e.target.value as Draft["format"])} className={inputClass}>
                    {FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {FORMAT_LABEL[f]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Category">
                {(control) => (
                  <select {...control} value={draft.category} onChange={(e) => set("category", e.target.value as Draft["category"])} className={inputClass}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABEL[c]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Type">
                {(control) => (
                  <select {...control} value={draft.type} onChange={(e) => set("type", e.target.value as Draft["type"])} className={inputClass}>
                    {PUZZLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {PUZZLE_TYPE_LABEL[t]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Difficulty">
                {(control) => (
                  <select {...control} value={draft.difficulty} onChange={(e) => set("difficulty", e.target.value as Draft["difficulty"])} className={inputClass}>
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {DIFFICULTY_LABEL[d]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
            <Field label="Question" error={problem?.fields?.question}>{(control) => <textarea {...control} rows={3} {...text("question")} />}</Field>

            {draft.type === "MULTIPLE_CHOICE" && (
              <fieldset aria-describedby={problem?.fields?.options && `${optionsName}-error`}>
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
                        maxLength={LIMITS.option}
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
                <FieldError id={`${optionsName}-error`}>{problem?.fields?.options}</FieldError>
              </fieldset>
            )}

            <Field label="Answer" error={problem?.fields?.answer}>{(control) => <input {...control} {...text("answer")} />}</Field>
            <Field label="Explanation" error={problem?.fields?.explanation}>{(control) => <textarea {...control} rows={3} {...text("explanation")} />}</Field>
          </div>
        </Card>
        {draft.format === "REEL" && (
          <Card title="Reel script">
            <ScriptFields value={draft.script} onChange={(script) => set("script", script)} error={problem?.fields?.script} />
          </Card>
        )}
        {draft.format === "REEL" && (
          <Card title="Video">
            <VideoField value={draft.video} onChange={(video) => set("video", video)} error={problem?.fields?.videoId} />
          </Card>
        )}
        <Card title="Image">
          <ImagePicker choices={choices} value={draft.image} onChange={(chosen) => set("image", chosen)} error={problem?.fields?.imageId} />
        </Card>
        <Card title="Post">
          <div className="grid gap-4">
            <Field label="Caption" error={problem?.fields?.caption}>{(control) => <textarea {...control} rows={5} {...text("caption")} />}</Field>
            <Field label="Hashtags (separate with spaces)" error={problem?.fields?.hashtags}>{(control) => <input {...control} {...text("hashtags")} />}</Field>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:sticky xl:top-24">
        <Card title={draft.format === "REEL" ? "Reel preview" : "Post preview"}>
          {draft.format === "REEL" && draft.video ? (
            <video src={draft.video.url} controls preload="metadata" className="mx-auto aspect-[9/16] max-h-[28rem] w-auto rounded-2xl bg-forest" aria-label="Reel preview" />
          ) : (
            <LargeImage category={draft.category} image={draft.image} title={draft.title || "this post"} />
          )}
          <p className="mt-4 text-sm wrap-anywhere whitespace-pre-line">{draft.caption || "Your caption will appear here."}</p>
          <p className="mt-2 text-sm font-semibold wrap-anywhere text-olive">{draft.hashtags}</p>
        </Card>
        <div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className={buttonClass()}>
              {saving ? "Saving…" : isNew ? "Save draft" : "Save changes"}
            </button>
            <Link href={cancelHref} className={buttonClass("secondary")}>
              Cancel
            </Link>
          </div>
          <div role="alert">
            {problem && (
              <p className="mt-4 flex gap-2 rounded-xl border border-copper p-3 text-sm font-medium">
                <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" />
                {problem.error}
              </p>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
