"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass } from "@/components/ui/field";
import { ImagePicker } from "@/components/media/image-picker";
import { VideoField } from "@/components/media/video-field";
import type { ImageRef } from "@/lib/images";
import { LIMITS, MIN_OPTIONS } from "@/lib/content-limits";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  FORMATS,
  FORMAT_LABEL,
  LANGUAGES,
  LANGUAGE_LABEL,
  type Content,
  type ContentOption,
  type ReelScript,
} from "@/lib/domain";
import { postText, reelText, tidyHashtags } from "@/lib/post-text";
import { missingForReview } from "@/lib/workflow";
import { createContentAction, updateContentAction, type SaveResult } from "@/server/content/actions";
import { Field } from "./form-field";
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

  const posted = { ...draft, hashtags: tidyHashtags(draft.hashtags), options: draft.options.filter((o) => o.text.trim()) };
  const preview = draft.format === "REEL" ? reelText(posted) : postText(posted);
  const missing = missingForReview(posted);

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
        <Card title="Post">
          <div className="grid gap-4">
            <Field label="Title" note="Only in Studio" error={problem?.fields?.title}>{(control) => <input {...control} required {...text("title")} />}</Field>
            <div className="grid gap-4 sm:grid-cols-3">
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
            </div>
          </div>
        </Card>
        <Card title="Post text">
          <div className="grid gap-4">
            <Field label="Caption" note="Posted on Facebook" error={problem?.fields?.caption}>{(control) => <textarea {...control} rows={5} {...text("caption")} />}</Field>
            <Field label="Hashtags" note="Posted on Facebook" error={problem?.fields?.hashtags}>
              {(control) => <input {...control} placeholder="#AhaPuzzle #BrainTeaser" {...text("hashtags")} />}
            </Field>
          </div>
        </Card>
        {draft.format === "REEL" ? (
          <Card title="Video">
            <VideoField value={draft.video} onChange={(video) => set("video", video)} error={problem?.fields?.videoId} />
          </Card>
        ) : (
          <Card title="Image">
            <ImagePicker choices={choices} value={draft.image} onChange={(chosen) => set("image", chosen)} error={problem?.fields?.imageId} />
          </Card>
        )}

      </div>

      <div className="grid gap-5 xl:sticky xl:top-24">
        <Card title="Facebook preview">
          {draft.format === "REEL" ? (
            draft.video ? (
              <video src={draft.video.url} controls preload="metadata" className="mx-auto aspect-[9/16] max-h-[28rem] w-auto rounded-2xl bg-forest" aria-label="Reel preview" />
            ) : (
              <p className="grid aspect-[9/16] max-h-[28rem] w-full place-items-center rounded-2xl border border-dashed text-sm">Add a video</p>
            )
          ) : (
            draft.image && <LargeImage category={draft.category} image={draft.image} title={draft.title || "this post"} />
          )}
          {/* Exactly the text Facebook will get. */}
          <p className={`text-sm wrap-anywhere whitespace-pre-line ${draft.format === "REEL" || draft.image ? "mt-4" : ""}`}>
            {preview || "The post text appears here as you type."}
          </p>
          {missing.length > 0 && <p className="mt-4 rounded-xl border border-dashed p-3 text-sm">Still needed before review: {missing.join(", ")}.</p>}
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
