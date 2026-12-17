"use client";

import { Plus } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { LIMITS, MAX_SCENE_SECONDS, MAX_SCENES } from "@/lib/content-limits";
import type { ReelScene, ReelScript } from "@/lib/domain";
import { Field, FieldError } from "./form-field";

const EMPTY: ReelScene = { narration: "", onScreenText: "", visual: "", seconds: null };

export function ScriptFields({ value, onChange, error }: { value: ReelScript; onChange: (script: ReelScript) => void; error?: string }) {
  const { scenes } = value;
  const change = (index: number, part: Partial<ReelScene>) =>
    onChange({ ...value, scenes: scenes.map((scene, i) => (i === index ? { ...scene, ...part } : scene)) });
  return (
    <div className="grid gap-4">
      <Field label="Hook">
        {(control) => (
          <input {...control} value={value.hook} maxLength={LIMITS.hook} onChange={(e) => onChange({ ...value, hook: e.target.value })} className={inputClass} />
        )}
      </Field>
      {scenes.map((scene, i) => (
        <fieldset key={i} className="grid gap-3 rounded-xl border p-4">
          <legend className="px-1 text-sm font-semibold">Scene {i + 1}</legend>
          <Field label="Narration">
            {(control) => (
              <textarea {...control} rows={2} value={scene.narration} maxLength={LIMITS.narration} onChange={(e) => change(i, { narration: e.target.value })} className={inputClass} />
            )}
          </Field>
          <Field label="Text on screen">
            {(control) => (
              <input {...control} value={scene.onScreenText} maxLength={LIMITS.onScreenText} onChange={(e) => change(i, { onScreenText: e.target.value })} className={inputClass} />
            )}
          </Field>
          <Field label="What is shown">
            {(control) => (
              <textarea {...control} rows={2} value={scene.visual} maxLength={LIMITS.visual} onChange={(e) => change(i, { visual: e.target.value })} className={inputClass} />
            )}
          </Field>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Field label="Seconds">
              {(control) => (
                <input
                  {...control}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={MAX_SCENE_SECONDS}
                  step="any"
                  value={scene.seconds ?? ""}
                  onChange={(e) => change(i, { seconds: e.target.value === "" ? null : Number(e.target.value) })}
                  className={`${inputClass} max-w-28`}
                />
              )}
            </Field>
            <button
              type="button"
              aria-label={`Remove scene ${i + 1}`}
              onClick={() => onChange({ ...value, scenes: scenes.filter((_, j) => j !== i) })}
              className={buttonClass("quiet")}
            >
              Remove scene
            </button>
          </div>
        </fieldset>
      ))}
      <div>
        <button
          type="button"
          disabled={scenes.length >= MAX_SCENES}
          onClick={() => onChange({ ...value, scenes: [...scenes, EMPTY] })}
          className={buttonClass("quiet")}
        >
          <Plus aria-hidden className="size-4" /> Add scene
        </button>
        <FieldError id="script-error">{error}</FieldError>
      </div>
    </div>
  );
}
