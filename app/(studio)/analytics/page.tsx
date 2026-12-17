import { ChartColumn } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { inputClass, labelClass } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { PreviewAction } from "@/components/ui/preview-action";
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
  const withReach = posts.filter((p) => p.metrics?.reach != null).sort((a, b) => b.metrics!.reach! - a.metrics!.reach!);
  const maxReach = withReach[0]?.metrics?.reach || 1;

  return (
    <>
      <PageHeader title="Analytics" description="Results for your newest published posts." />
      {posts.length === 0 ? (
        <EmptyState icon={ChartColumn} title="No published posts yet">
          <p>Results appear here after you publish a post.</p>
        </EmptyState>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {METRICS.map(({ key, label }) => {
              const { sum, known } = total(posts, key);
              return (
                <li key={key} className="rounded-2xl border bg-olive/10 p-4">
                  <p className="text-sm font-medium">{label}</p>
                  <p className="text-3xl font-extrabold">
                    <Value value={sum} />
                  </p>
                  <p className="text-xs">
                    From {known} of {posts.length} posts
                  </p>
                </li>
              );
            })}
          </ul>

          <Card title="Reach by post" className="mt-5">
            <ul className="space-y-3 text-sm">
              {withReach.map((p) => (
                <li key={p.id} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[16rem_minmax(0,1fr)]">
                  <span className="font-medium">{p.title}</span>
                  <span className="flex items-center gap-3">
                    <span className="flex-1">
                      <span
                        aria-hidden
                        className="block h-4 rounded-r bg-olive"
                        style={{ width: `${(p.metrics!.reach! / maxReach) * 100}%` }}
                      />
                    </span>
                    <span className="w-12 text-right font-semibold tabular-nums">{formatNumber(p.metrics!.reach!)}</span>
                  </span>
                </li>
              ))}
            </ul>
            {withReach.length < posts.length && (
              <p className="mt-4 text-sm">Posts without reach data are not shown ({posts.length - withReach.length}).</p>
            )}
          </Card>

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
                    <th scope="col">
                      <span className="sr-only">Actions</span>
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
                      <td className="py-2 text-right">
                        <PreviewAction label="Update" confirmLabel="Save metrics" title={`Metrics for “${p.title}”`} variant="quiet">
                          Leave a field empty if the number isn&apos;t available. Enter 0 only for a real zero.
                          <div className="mt-4 grid grid-cols-2 gap-3">
                            {METRICS.map((m) => (
                              <div key={m.key}>
                                <label htmlFor={`${p.id}-${m.key}`} className={labelClass}>
                                  {m.label}
                                </label>
                                <input
                                  id={`${p.id}-${m.key}`}
                                  type="number"
                                  min={0}
                                  step={1}
                                  defaultValue={p.metrics?.[m.key] ?? ""}
                                  className={inputClass}
                                />
                              </div>
                            ))}
                          </div>
                        </PreviewAction>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-sm">Engagement is reactions, comments and shares divided by reach.</p>
          </Card>
        </>
      )}
    </>
  );
}
