/** Simple puzzle-piece mark drawn for this app. Swap in the official logo file when available. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-grid shrink-0 place-items-center rounded-xl bg-cornsilk ${className}`}>
      <svg viewBox="0 0 24 24" aria-hidden className="size-3/4 rotate-12 fill-clay">
        <path d="M4 7h5a3 3 0 1 1 5 0h5v5a3 3 0 1 1 0 5v4h-5a3 3 0 1 0-5 0H4v-4a3 3 0 1 0 0-5z" />
      </svg>
    </span>
  );
}

export function Wordmark({ withTagline = true }: { withTagline?: boolean }) {
  return (
    <span className="flex items-center gap-3 text-cornsilk">
      <LogoMark className="size-11" />
      <span>
        <span className="block text-xl leading-tight font-extrabold sm:text-2xl">
          Aha<span className="text-clay">Puzzle</span> Studio
        </span>
        {withTagline && <span className="hidden text-sm font-medium sm:block">Think • Solve • Have Fun!</span>}
      </span>
    </span>
  );
}
