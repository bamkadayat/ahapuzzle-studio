import type { VideoRef } from "@/lib/videos";

/** Plays the original file. Nothing is loaded until it is played, apart from its first details. */
export function ReelVideo({ video, className = "" }: { video: VideoRef; className?: string }) {
  return (
    <video
      src={video.url}
      controls
      playsInline
      preload="metadata"
      aria-label={`Video ${video.fileName}`}
      className={`aspect-[9/16] rounded-2xl bg-forest object-contain ${className}`}
    />
  );
}
