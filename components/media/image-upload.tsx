"use client";

import { CircleCheck, ImageUp, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { formatBytes } from "@/lib/format";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS, type ImageRef } from "@/lib/images";
import { allowUploadAction, saveImageAction } from "@/server/media/actions";

const TYPES: string[] = Object.values(IMAGE_TYPES);

/** Early checks, so a wrong file fails at once. Cloudinary and the server check again. */
async function problemWith(file: File): Promise<string | null> {
  if (!TYPES.includes(file.type)) return "Choose a PNG, JPEG or WebP image.";
  if (file.size > MAX_IMAGE_BYTES) return `Choose an image of ${formatBytes(MAX_IMAGE_BYTES)} or less.`;
  try {
    const { width, height } = await createImageBitmap(file);
    if (width * height > MAX_IMAGE_PIXELS) return `Choose an image of ${MAX_IMAGE_PIXELS / 1e6} megapixels or less.`;
  } catch {
    return "This file can't be read as an image.";
  }
  return null;
}

/** XMLHttpRequest, because `fetch` can't report upload progress. */
export function send(url: string, body: FormData, onProgress: (percent: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    request.onload = () => resolve(request.status === 200);
    request.onerror = request.ontimeout = () => resolve(false);
    request.timeout = 120_000;
    request.open("POST", url);
    request.send(body);
  });
}

export function ImageUpload({ onUploaded }: { onUploaded?: (image: ImageRef) => void }) {
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const busy = useRef(false);

  async function upload(file: File | undefined) {
    if (!file || busy.current) return;
    busy.current = true;
    setError("");
    setDone("");
    setPercent(0);
    try {
      const problem = await problemWith(file);
      if (problem) return setError(problem);

      const allowed = await allowUploadAction();
      if (!allowed.ok) return setError(allowed.error);
      const { url, fields, storageKey } = allowed.permission;
      const body = new FormData();
      for (const [name, value] of Object.entries(fields)) body.append(name, value);
      body.append("file", file);
      if (!(await send(url, body, setPercent))) return setError("The upload didn't work. Check your connection, then try again.");

      const saved = await saveImageAction({ storageKey, fileName: file.name });
      if (!saved.ok) return setError(saved.error);
      setDone(file.name);
      onUploaded?.(saved.image);
    } catch {
      setError("We couldn't reach the server. Check your connection, then try again.");
    } finally {
      busy.current = false;
      setPercent(null);
    }
  }

  return (
    <div>
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(e.dataTransfer.files[0]);
        }}
        className={`flex min-h-36 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-forest/30 p-5 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-olive ${percent === null ? "cursor-pointer hover:bg-olive/10" : "cursor-progress"}`}
      >
        <ImageUp aria-hidden className="size-8 text-copper" />
        <span className="font-semibold">{percent === null ? "Choose an image or drop it here" : "Uploading…"}</span>
        {percent === null ? (
          <span className="text-sm">PNG, JPEG or WebP, up to 10 MB</span>
        ) : (
          <progress aria-label="Upload progress" max={100} value={percent} className="mt-1 h-2 w-48 max-w-full accent-olive" />
        )}
        <input
          type="file"
          accept={TYPES.join(",")}
          disabled={percent !== null}
          className="sr-only"
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            // Lets the same file be chosen again after an error.
            e.target.value = "";
          }}
        />
      </label>
      <div role="alert">
        {error && (
          <p className="mt-3 flex gap-2 rounded-xl border border-copper p-3 text-sm font-medium">
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" /> {error}
          </p>
        )}
      </div>
      <div role="status">
        {done && (
          <p className="mt-3 flex gap-2 rounded-xl bg-olive/15 p-3 text-sm font-medium">
            <CircleCheck aria-hidden className="size-5 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{done} is in your library.</span>
          </p>
        )}
      </div>
    </div>
  );
}
