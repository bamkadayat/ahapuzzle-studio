import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/domain";

const STYLE: Record<Category, { stroke: string; dot: string }> = {
  VISUAL: { stroke: "stroke-olive", dot: "bg-olive" },
  QUIZ: { stroke: "stroke-clay", dot: "bg-clay" },
  LOGIC: { stroke: "stroke-copper", dot: "bg-copper" },
  OBSERVATION: { stroke: "stroke-forest", dot: "bg-forest" },
};
const R = 40;
const LENGTH = 2 * Math.PI * R;
const GAP = 2;

export function CategoryDonut({ counts }: { counts: Record<Category, number> }) {
  const total = CATEGORIES.reduce((sum, c) => sum + counts[c], 0);
  const slices = CATEGORIES.map((category, i) => ({
    category,
    start: CATEGORIES.slice(0, i).reduce((sum, c) => sum + counts[c], 0),
    size: counts[category],
  })).filter((s) => s.size > 0);

  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 100 100" aria-hidden className="size-full -rotate-90">
          {slices.map(({ category, start, size }) => (
            <circle
              key={category}
              cx="50"
              cy="50"
              r={R}
              fill="none"
              strokeWidth="18"
              className={STYLE[category].stroke}
              strokeDasharray={`${Math.max((size / total) * LENGTH - (slices.length > 1 ? GAP : 0), 0)} ${LENGTH}`}
              strokeDashoffset={(-start / total) * LENGTH}
            />
          ))}
        </svg>
        <p className="absolute inset-0 grid place-content-center text-center">
          <span className="text-2xl leading-none font-extrabold">{total}</span>
          <span className="text-sm">Total</span>
        </p>
      </div>
      <ul className="min-w-56 flex-1 space-y-2.5 text-sm">
        {CATEGORIES.map((c) => (
          <li key={c} className="flex items-center gap-3">
            <span aria-hidden className={`size-3 shrink-0 rounded-full ${STYLE[c].dot}`} />
            <span className="flex-1">{CATEGORY_LABEL[c]}</span>
            <span className="whitespace-nowrap tabular-nums">
              <strong>{counts[c]}</strong> ({total ? Math.round((counts[c] / total) * 100) : 0}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
