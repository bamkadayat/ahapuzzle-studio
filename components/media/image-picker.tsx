"use client";

import { ImageOff } from "lucide-react";
import { useId, useState } from "react";
import type { ImageRef } from "@/lib/images";
import { ImageUpload } from "./image-upload";
import { StoredImage } from "./stored-image";

const TILE =
  "relative grid aspect-3/2 cursor-pointer place-items-center overflow-hidden rounded-lg border-2 border-transparent has-checked:border-olive has-checked:ring-2 has-checked:ring-olive has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-olive";

export function ImagePicker({
  choices,
  value,
  onChange,
  error,
}: {
  choices: ImageRef[];
  value: ImageRef | null;
  onChange: (image: ImageRef | null) => void;
  error?: string;
}) {
  const name = useId();
  // Keeps an older chosen image in the list, even when only the newest are offered.
  const [first] = useState(value);
  const extra = [value, first].filter((image): image is ImageRef => Boolean(image));
  const images = [...new Map([...extra.filter((e) => !choices.some((c) => c.id === e.id)), ...choices].map((i) => [i.id, i])).values()];

  return (
    <div className="grid gap-4">
      <fieldset aria-describedby={error && `${name}-error`}>
        <legend className="mb-2 text-sm font-semibold">Choose from your library</legend>
        <div className="grid max-h-80 grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3">
          <label className={`${TILE} bg-olive/10`}>
            <input type="radio" name={name} checked={!value} onChange={() => onChange(null)} className="sr-only" />
            <span className="grid place-items-center gap-1 text-sm font-medium">
              <ImageOff aria-hidden className="size-5" /> No image
            </span>
          </label>
          {images.map((image) => (
            <label key={image.id} className={TILE} title={image.fileName}>
              <input type="radio" name={name} checked={value?.id === image.id} onChange={() => onChange(image)} className="sr-only" />
              <StoredImage image={image} size="thumb" alt={image.fileName} className="size-full object-cover" />
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p id={`${name}-error`} className="text-sm font-medium">
          {error}
        </p>
      )}
      <ImageUpload onUploaded={onChange} />
    </div>
  );
}
