import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatusActions } from "@/components/content/status-actions";
import { LargeImage } from "@/components/content/thumbnail";
import { ScriptView } from "@/components/content/script-view";
import { ReelVideo } from "@/components/media/reel-video";
import { CategoryBadge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { FORMAT_LABEL, LANGUAGE_LABEL } from "@/lib/domain";
import { getTimeZone, listForReview } from "@/server/data/content";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const [{ items, total }, timeZone] = await Promise.all([listForReview(), getTimeZone()]);
  return (
    <>
      <PageHeader title="Approvals" description="Approving never schedules or publishes a post." />
      {total > items.length && (
        <p className="mb-4 text-sm font-medium">
          Showing the {items.length} that have waited longest, of {total}.
        </p>
      )}
      {items.length ? (
        <ul className="grid gap-5">
          {items.map((c) => (
            <li key={c.id} className="grid gap-5 rounded-2xl border p-5 md:grid-cols-[14rem_minmax(0,1fr)]">
              {c.format === "REEL" && c.video ? (
                <ReelVideo video={c.video} className="mx-auto max-h-96 w-auto" />
              ) : (
                <LargeImage category={c.category} image={c.image} title={c.title} />
              )}
              <div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={c.status} />
                  <CategoryBadge category={c.category} />
                  <span className="text-sm">
                    {LANGUAGE_LABEL[c.language]} · {FORMAT_LABEL[c.format]}
                  </span>
                </div>
                <h2 className="mt-3 text-xl font-bold">
                  <Link href={`/content/${c.id}`} className="hover:underline">
                    {c.title}
                  </Link>
                </h2>
                <dl className="mt-3 grid gap-3 text-sm lg:grid-cols-2">
                  <div>
                    <dt className="font-semibold">Question</dt>
                    <dd>{c.question || "In the image"}</dd>
                    {c.options.map((o, i) => (
                      <dd key={i} className={`mt-1 ${o.isCorrect ? "font-semibold" : ""}`}>
                        {String.fromCharCode(65 + i)}. {o.text}
                        {o.isCorrect && " (correct)"}
                      </dd>
                    ))}
                  </div>
                  <div>
                    <dt className="font-semibold">Answer</dt>
                    <dd>{c.answer || "Not written yet"}</dd>
                  </div>
                  <div className="lg:col-span-2">
                    <dt className="font-semibold">Caption</dt>
                    <dd className="whitespace-pre-line">{c.caption || "Not written yet"}</dd>
                    <dd className="mt-1 font-semibold text-olive">{c.hashtags}</dd>
                  </div>
                  {c.script && (
                    <div className="lg:col-span-2">
                      <dt className="mb-1 font-semibold">Script</dt>
                      <dd>
                        <ScriptView script={c.script} />
                      </dd>
                    </div>
                  )}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <StatusActions content={c} timeZone={timeZone} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={CircleCheck} title="You're all caught up">
          <p>Content appears here when you send it for review.</p>
        </EmptyState>
      )}
    </>
  );
}
