"use client";

import { Film, TriangleAlert, X } from "lucide-react";
import { useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";
import { formatDuration, MAX_VIDEO_BYTES, MAX_VIDEO_MB, reelProblems, VIDEO_TYPE, type VideoRef } from "@/lib/videos";
import { allowVideoUploadAction, saveVideoAction } from "@/server/media/actions";
import { send } from "./image-upload";

/** Reads length and size in the browser, so a wrong file fails at once. The server checks again. */
function measure(file: File): Promise<{ width: number; height: number; durationMs: number } | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (result: { width: number; height: number; durationMs: number } | null) => {
      // Stop reading the file before letting it go, or the browser reports a missing file.
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(result);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => done({ width: video.videoWidth, height: video.videoHeight, durationMs: Math.round(video.duration * 1000) });
    video.onerror = () => done(null);
    video.src = url;
  });
}

async function problemsWith(file: File): Promise<string[]> {
  if (file.type !== VIDEO_TYPE) return ["Choose an MP4 video."];
  if (file.size > MAX_VIDEO_BYTES) return [`Choose a video of ${formatBytes(MAX_VIDEO_BYTES)} or less. This one is ${formatBytes(file.size)}.`];
  const measured = await measure(file);
  // Some browsers can't read every MP4. The server measures it anyway.
  if (!measured || !measured.width) return [];
  return reelProblems({ ...measured, sizeBytes: file.size, frameRate: null });
}

/** The Reel's video: upload one, see it, or take it off. */
export function VideoField({ value, onChange, error }: { value: VideoRef | null; onChange: (video: VideoRef | null) => void; error?: string }) {
  const [percent, setPercent] = useState<number | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const busy = useRef(false);

  async function upload(file: File | undefined) {
    if (!file || busy.current) return;
    busy.current = true;
    setProblems([]);
    setMessage("");
    setPercent(0);
    const fail = (text: string, reasons: string[] = []) => (setMessage(text), setProblems(reasons));
    try {
      const early = await problemsWith(file);
      if (early.length) return fail("This video can't be a Reel.", early);

      const allowed = await allowVideoUploadAction();
      if (!allowed.ok) return fail(allowed.error);
      const { url, fields, storageKey } = allowed.permission;
      const body = new FormData();
      for (const [name, field] of Object.entries(fields)) body.append(name, field);
      body.append("file", file);
      if (!(await send(url, body, setPercent))) return fail("The upload didn't work. Check your connection, then try again.");

      const saved = await saveVideoAction({ storageKey, fileName: file.name });
      if (!saved.ok) return fail(saved.error, saved.problems);
      onChange(saved.video);
    } catch {
      fail("We couldn't reach the server. Check your connection, then try again.");
    } finally {
      busy.current = false;
      setPercent(null);
    }
  }

  return (
    <div className="grid gap-3">
      {value && (
        <div className="flex flex-wrap items-start gap-4">
          <video src={value.url} controls preload="metadata" className="aspect-[9/16] w-40 rounded-xl bg-forest object-contain" aria-label={`Video ${value.fileName}`} />
          <div className="grid min-w-0 flex-1 gap-1 text-sm">
            <p className="font-semibold wrap-anywhere">{value.fileName}</p>
            <p>
              {formatDuration(value.durationMs)} · {value.width} × {value.height} · {formatBytes(value.sizeBytes)}
            </p>
            <button type="button" onClick={() => onChange(null)} className={`${buttonClass("secondary")} mt-2 justify-self-start`}>
              <X aria-hidden className="size-4" /> Remove video
            </button>
          </div>
        </div>
      )}
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(e.dataTransfer.files[0]);
        }}
        className={`flex min-h-32 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-forest/30 p-5 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-olive ${percent === null ? "cursor-pointer hover:bg-olive/10" : "cursor-progress"}`}
      >
        <Film aria-hidden className="size-8 text-copper" />
        <span className="font-semibold">
          {percent !== null ? "Uploading…" : value ? "Choose another video or drop it here" : "Choose a video or drop it here"}
        </span>
        {percent === null ? (
          <span className="text-sm">MP4, up to {MAX_VIDEO_MB} MB, portrait 9:16, 3 to 90 seconds</span>
        ) : (
          <progress aria-label="Upload progress" max={100} value={percent} className="mt-1 h-2 w-48 max-w-full accent-olive" />
        )}
        <input
          type="file"
          accept={VIDEO_TYPE}
          disabled={percent !== null}
          className="sr-only"
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <div role="alert">
        {(message || error) && (
          <div className="flex gap-2 rounded-xl border border-copper p-3 text-sm font-medium">
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" />
            <div>
              <p>{message || error}</p>
              {problems.length > 0 && (
                <ul className="mt-1 list-disc pl-5 font-normal">
                  {problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
