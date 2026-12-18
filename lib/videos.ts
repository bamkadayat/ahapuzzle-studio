/** Reels are uploaded as MP4 only, and kept small. */
export const VIDEO_TYPE = "video/mp4";
export const MAX_VIDEO_MB = 8;
export const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;

/** Meta's Reel rules (developers.facebook.com, Reels publishing, checked 2026-12-18). */
export const REEL = {
  minSeconds: 3,
  maxSeconds: 90,
  minWidth: 540,
  minHeight: 960,
  minFps: 24,
  maxFps: 60,
} as const;
/** 9:16, with room for sizes such as 720 × 1282 that encoders round to. */
const PORTRAIT = 9 / 16;
const RATIO_TOLERANCE = 0.01;

/** What a page needs to show a video. */
export type VideoRef = { id: string; url: string; fileName: string; width: number; height: number; durationMs: number; sizeBytes: number };

export type VideoDetails = { width: number; height: number; durationMs: number; sizeBytes: number; frameRate: number | null };

/** Reasons a video can't become a Reel, in plain words. Empty when it fits. */
export function reelProblems({ width, height, durationMs, sizeBytes, frameRate }: VideoDetails): string[] {
  const problems: string[] = [];
  const seconds = durationMs / 1000;
  if (sizeBytes > MAX_VIDEO_BYTES) problems.push(`It's larger than ${MAX_VIDEO_MB} MB.`);
  if (seconds < REEL.minSeconds || seconds > REEL.maxSeconds)
    problems.push(`It's ${seconds.toFixed(1)} seconds long. Reels must be ${REEL.minSeconds} to ${REEL.maxSeconds} seconds.`);
  if (Math.abs(width / height - PORTRAIT) > RATIO_TOLERANCE)
    problems.push(`It's ${width} × ${height}. Reels must be portrait, 9:16, such as 720 × 1280.`);
  else if (width < REEL.minWidth || height < REEL.minHeight)
    problems.push(`It's ${width} × ${height}. Reels must be at least ${REEL.minWidth} × ${REEL.minHeight}.`);
  if (frameRate !== null && (frameRate < REEL.minFps - 0.5 || frameRate > REEL.maxFps + 0.5))
    problems.push(`It has ${Math.round(frameRate)} frames per second. Reels need ${REEL.minFps} to ${REEL.maxFps}.`);
  return problems;
}

export function formatDuration(durationMs: number): string {
  const seconds = Math.round(durationMs / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
