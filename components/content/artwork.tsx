import { ImageOff } from "lucide-react";
import type { ArtKind, MediaAsset } from "@/lib/domain";

const A = "fill-olive";
const B = "fill-clay";
const C = "fill-copper";

function Shapes({ kind }: { kind: Exclude<ArtKind, "sequence" | "question"> }) {
  switch (kind) {
    case "pair":
      return (
        <>
          <path d="M60 8v64" className="stroke-forest/30" />
          {[30, 90].map((x) => (
            <g key={x}>
              <circle cx={x} cy="40" r="17" className={B} />
              <circle cx={x - 6} cy="36" r="4" className="fill-forest" />
              <circle cx={x + 6} cy="36" r={x === 90 ? 2.5 : 4} className="fill-forest" />
              <path d={`M${x - 4} 45h8l-4 6z`} className={C} />
            </g>
          ))}
        </>
      );
    case "count":
      return Array.from({ length: 12 }, (_, i) => (
        <circle
          key={i}
          cx={24 + (i % 4) * 24}
          cy={18 + Math.floor(i / 4) * 22}
          r="7.5"
          className={i === 6 ? C : i % 2 ? A : B}
        />
      ));
    case "shapes":
      return (
        <>
          <circle cx="26" cy="40" r="13" className={A} />
          <rect x="48" y="28" width="24" height="24" rx="3" className={B} />
          <path d="M94 26l14 26H80z" className={C} />
        </>
      );
    case "maze":
      return (
        <path
          d="M18 66V14h84v52H36V30h48v20H54"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-olive"
        />
      );
  }
}

/** Placeholder artwork for sample images. Decorative unless `alt` is given. */
export function Artwork({
  media,
  alt = "",
  className = "",
}: {
  media: MediaAsset | null;
  alt?: string;
  className?: string;
}) {
  if (!media) {
    return (
      <span className={`grid place-items-center rounded-lg border border-dashed border-forest/30 ${className}`}>
        <ImageOff aria-hidden className="size-5 text-forest/70" />
        <span className="sr-only">No image</span>
      </span>
    );
  }
  const text = media.artText ?? "?";
  return (
    <svg
      viewBox="0 0 120 80"
      preserveAspectRatio="xMidYMid meet"
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={`rounded-lg ${media.art === "maze" || media.art === "pair" ? "bg-olive/20" : "bg-clay/30"} ${className}`}
    >
      {media.art === "sequence" || media.art === "question" ? (
        <text
          x="60"
          y="41"
          textAnchor="middle"
          dominantBaseline="middle"
          className="fill-forest font-bold"
          fontSize={Math.min(24, 210 / text.length)}
        >
          {text}
        </text>
      ) : (
        <Shapes kind={media.art} />
      )}
    </svg>
  );
}
