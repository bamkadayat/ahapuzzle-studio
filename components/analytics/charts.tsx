import { formatNumber } from "@/lib/format";

export type Part = { label: string; value: number | null; colour: string; swatch: string };

const R = 48;
const CIRCLE = 2 * Math.PI * R;
/** Surface-coloured space between segments, in the drawing's units. */
const GAP = 2;

/** A ring split into parts, with the total in the middle. Each part's number is also in the legend. */
export function Ring({ parts, caption }: { parts: Part[]; caption: string }) {
  const known = parts.filter((p) => p.value !== null);
  const total = known.length ? known.reduce((sum, p) => sum + p.value!, 0) : null;
  const drawn = parts.filter((p) => (p.value ?? 0) > 0);
  let start = 0;
  return (
    <figure>
      <div className="relative mx-auto aspect-square w-full max-w-56">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={R} fill="none" strokeWidth="12" className="stroke-forest/10" />
          {total !== null &&
            total > 0 &&
            drawn.map((p) => {
              const length = (p.value! / total) * CIRCLE;
              const arc = Math.max(0.5, length - (drawn.length > 1 ? GAP : 0));
              const offset = -start;
              start += length;
              return (
                <circle
                  key={p.label}
                  cx="60"
                  cy="60"
                  r={R}
                  fill="none"
                  strokeWidth="12"
                  strokeDasharray={`${arc} ${CIRCLE - arc}`}
                  strokeDashoffset={offset}
                  className={p.colour}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <span className="text-4xl font-extrabold tabular-nums">{total === null ? "–" : formatNumber(total)}</span>
          <span className="text-sm">{caption}</span>
        </div>
      </div>
      <figcaption>
        <ul className="mt-5 grid grid-cols-3 gap-3">
          {parts.map((p) => (
            <li key={p.label}>
              <span className="flex items-center gap-2 text-sm">
                <span aria-hidden className={`size-3 shrink-0 rounded-sm ${p.swatch}`} />
                {p.label}
              </span>
              <span className="mt-0.5 block text-lg font-bold tabular-nums">
                {p.value === null ? <span className="text-sm font-normal italic">Not available</span> : formatNumber(p.value)}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

/** Steps of 1, 2 or 5 times a power of ten, so the axis reads in round numbers. Counts never get half steps. */
function axis(max: number): { top: number; ticks: number[] } {
  const rough = Math.max(max, 4) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power);
  const top = Math.ceil(Math.max(max, 1) / step) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

export type Column = { id: string; title: string; date: string; views: number | null; reach: number | null };

/**
 * One column per post: views in a light column, reach in a dark one in front
 * of it, on one scale. The numbers sit on top, so the axis is only a guide.
 */
export function Columns({ columns }: { columns: Column[] }) {
  const { top, ticks } = axis(Math.max(0, ...columns.flatMap((c) => [c.views ?? 0, c.reach ?? 0])));
  const at = (n: number) => `${(n / top) * 100}%`;
  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">Views and reach by post</span>
        <span className="flex gap-4 text-sm">
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm bg-olive/30" /> Views
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm bg-olive" /> Reach
          </span>
        </span>
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        {/* Room above the tallest column for its label. */}
        <div aria-hidden className="relative mt-14 h-48 text-right text-xs tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: at(tick) }}>
              {formatNumber(tick)}
            </span>
          ))}
          <span className="invisible">{formatNumber(top)}</span>
        </div>
        <div className="min-w-0">
          <div className="relative mt-14 h-48">
            {ticks.map((tick) => (
              <span key={tick} aria-hidden className="absolute inset-x-0 h-px bg-forest/10" style={{ bottom: at(tick) }} />
            ))}
            <ol className="absolute inset-0 flex justify-around">
              {columns.map((c) => {
                const tallest = Math.max(c.views ?? 0, c.reach ?? 0);
                return (
                  <li key={c.id} className="relative flex w-6 justify-center">
                    {c.views !== null && (
                      <span aria-hidden className="absolute bottom-0 w-6 rounded-t bg-olive/30" style={{ height: at(c.views) }} />
                    )}
                    {c.reach !== null && <span aria-hidden className="absolute bottom-0 w-6 rounded-t bg-olive" style={{ height: at(c.reach) }} />}
                    <span
                      className="absolute mb-2 rounded-lg border bg-cornsilk px-2 py-1 text-center leading-tight whitespace-nowrap shadow-sm"
                      style={{ bottom: at(tallest) }}
                    >
                      {c.views === null && c.reach === null ? (
                        <span className="block text-xs italic">No numbers yet</span>
                      ) : (
                        <>
                          <span className="block text-sm font-bold tabular-nums">{c.views === null ? "–" : formatNumber(c.views)}</span>
                          <span className="block text-xs tabular-nums">{c.reach === null ? "reach not available" : `${formatNumber(c.reach)} reach`}</span>
                        </>
                      )}
                      <span className="sr-only">
                        {c.title}: {c.views === null ? "views not available" : `${formatNumber(c.views)} views`}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <ol aria-hidden className="mt-2 flex justify-around">
            {columns.map((c) => (
              <li key={c.id} className="flex w-6 justify-center">
                <span className="block w-24 shrink-0 text-center text-xs">
                  <span className="block font-semibold">{c.date}</span>
                  <span className="block truncate" title={c.title}>
                    {c.title}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </figure>
  );
}
