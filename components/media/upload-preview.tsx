"use client";

import { ImageUp, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { formatBytes } from "@/lib/format";

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

type Picked = { name: string; size: number; url: string; width?: number; height?: number };

/** Checks and previews a file in the browser. Uploading arrives in Phase 5. */
export function UploadPreview() {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [error, setError] = useState("");

  const url = picked?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  function pick(file: File | undefined) {
    if (!file) return;
    setPicked(null);
    if (!TYPES.includes(file.type)) return setError("Choose a PNG, JPEG or WebP image.");
    if (file.size > MAX_BYTES) return setError(`Choose an image under ${formatBytes(MAX_BYTES)}.`);
    setError("");
    setPicked({ name: file.name, size: file.size, url: URL.createObjectURL(file) });
  }

  return (
    <div>
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files[0]);
        }}
        className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-forest/30 p-5 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-olive hover:bg-olive/10"
      >
        <ImageUp aria-hidden className="size-8 text-copper" />
        <span className="font-semibold">Choose an image or drop it here</span>
        <span className="text-sm">PNG, JPEG or WebP, up to 10 MB</span>
        <input type="file" accept={TYPES.join(",")} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      <div role="alert">{error && <p className="mt-3 rounded-xl border border-copper p-3 text-sm font-semibold">{error}</p>}</div>
      <div role="status">
        {picked && (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {/* A local object URL can't go through the image optimiser. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={picked.url}
              alt={`Preview of ${picked.name}`}
              className="h-28 max-w-full rounded-lg object-contain"
              onLoad={(e) => {
                const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
                setPicked((p) => p && { ...p, width, height });
              }}
              onError={() => {
                setPicked(null);
                setError("This file can't be read as an image.");
              }}
            />
            <div className="min-w-0 text-sm">
              <p className="font-semibold wrap-anywhere">{picked.name}</p>
              <p>
                {picked.width ? `${picked.width} × ${picked.height} px, ` : ""}
                {formatBytes(picked.size)}
              </p>
              <p className="mt-2 flex gap-2 font-medium">
                <Info aria-hidden className="size-5 shrink-0" /> Preview only. The image was not uploaded.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
