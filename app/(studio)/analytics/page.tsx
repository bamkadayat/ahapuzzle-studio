import { ChartColumn, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Columns, Ring } from "@/components/analytics/charts";
import { AnalyticsRefresh } from "@/components/facebook/analytics-refresh";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/lib/dates";
import { engagementRate, type Metrics, type PublishedPost } from "@/lib/domain";
import { formatNumber, formatPercent } from "@/lib/format";
import { getTimeZone, listPublished } from "@/server/data/content";

export const metadata: Metadata = { title: "Analytics" };

const METRICS: { key: keyof Metrics; label: string }[] = [
  { key: "reach", label: "Reach" },
  { key: "views", label: "Views" },
  { key: "reactions", label: "Reactions" },
  { key: "comments", label: "Comments" },
  { key: "shares", label: "Shares" },
];

/** Unavailable is never shown as zero. */
function Value({ value, format = formatNumber }: { value: number | null; format?: (n: number) => string }) {
  return value === null ? <span className="text-xs italic">Not available</span> : format(value);
}

function total(posts: PublishedPost[], key: keyof Metrics) {
  const known = posts.flatMap((p) => p.metrics?.[key] ?? []);
  return { sum: known.length ? known.reduce((a, b) => a + b, 0) : null, known: known.length };
}

export default async function AnalyticsPage() {
  const [posts, timeZone] = await Promise.all([listPublished(), getTimeZone()]);
  const sums = Object.fromEntries(METRICS.map(({ key }) => [key, total(posts, key)])) as Record<keyof Metrics, ReturnType<typeof total>>;
  const rate = engagementRate(Object.fromEntries(METRICS.map(({ key }) => [key, sums[key].sum])) as Metrics);
  const partly = (key: keyof Metrics) => (sums[key].known < posts.length ? `From ${sums[key].known} of ${posts.length} posts` : undefined);
  const tiles = [
    { label: "Posts", value: formatNumber(posts.length) },
    { label: "Reach", value: sums.reach.sum === null ? "–" : formatNumber(sums.reach.sum), note: partly("reach") },
    { label: "Views", value: sums.views.sum === null ? "–" : formatNumber(sums.views.sum), note: partly("views") },
    { label: "Engagement rate", value: rate === null ? "–" : formatPercent(rate) },
  ];
  // The newest posts, oldest first, so time runs left to right.
  const columns = posts
    .slice(0, 8)
    .reverse()
    .map((p) => ({ id: p.id, title: p.title, date: formatDate(p.publishedAt, timeZone), views: p.metrics?.views ?? null, reach: p.metrics?.reach ?? null }));

  return (
    <>
      <PageHeader title="Analytics" description="Results for your newest published posts." />
      <AnalyticsRefresh />
      {posts.length === 0 ? (
        <EmptyState icon={ChartColumn} title="No published posts yet">
          <p>Results appear here after you publish a post.</p>
        </EmptyState>
      ) : (
        <>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Card title="Engagement">
              <Ring
                caption="interactions"
                parts={[
                  { label: "Reactions", value: total(posts, "reactions").sum, colour: "stroke-forest", swatch: "bg-forest" },
                  { label: "Comments", value: total(posts, "comments").sum, colour: "stroke-clay", swatch: "bg-clay" },
                  { label: "Shares", value: total(posts, "shares").sum, colour: "stroke-olive", swatch: "bg-olive" },
                ]}
              />
              {rate !== null && (
                <p className="mt-5 flex items-center gap-2 border-t pt-4 text-sm">
                  <Sparkles aria-hidden className="size-4 shrink-0 text-copper" />
                  <span>
                    <strong>{formatPercent(rate)}</strong> of the people reached interacted.
                  </span>
                </p>
              )}
            </Card>

            <Card title="Results">
              <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {tiles.map((t, i) => (
                  <li key={t.label} className={`rounded-xl border p-3 ${i === 0 ? "bg-olive/15" : ""}`}>
                    <p className="text-sm">{t.label}</p>
                    <p className="text-2xl font-extrabold tabular-nums">{t.value}</p>
                    {t.note && <p className="text-xs">{t.note}</p>}
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                <Columns columns={columns} />
              </div>
            </Card>
          </div>

          <Card title="All published posts" className="mt-5">
            <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Post metrics table">
              <table className="w-full min-w-5xl text-sm">
                <thead>
                  <tr className="bg-olive/10 text-left">
                    <th scope="col" className="px-3 py-2.5">
                      Post
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Published
                    </th>
                    {METRICS.map((m) => (
                      <th key={m.key} scope="col" className="px-3 py-2.5 text-right">
                        {m.label}
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Engagement
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {posts.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2">
                        <Link href={`/content/${p.contentId}`} className="font-semibold hover:underline">
                          {p.title}
                        </Link>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(p.publishedAt, timeZone)}</td>
                      {METRICS.map((m) => (
                        <td key={m.key} className="px-3 py-2 text-right tabular-nums">
                          <Value value={p.metrics?.[m.key] ?? null} />
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right tabular-nums">
                        <Value value={p.metrics && engagementRate(p.metrics)} format={formatPercent} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-sm">
              Reach is how many people saw it, and views how often it was seen. Engagement is reactions, comments and shares divided by
              reach. &ldquo;Not available&rdquo; means Facebook didn&apos;t give that number.
            </p>
          </Card>
        </>
      )}
    </>
  );
}
