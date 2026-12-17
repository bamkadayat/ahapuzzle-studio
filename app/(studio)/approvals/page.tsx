import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Artwork } from "@/components/content/artwork";
import { StatusActions } from "@/components/content/status-actions";
import { CategoryBadge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getTimeZone, listContent } from "@/server/data/content";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const [items, timeZone] = await Promise.all([listContent({ status: "READY_FOR_REVIEW" }), getTimeZone()]);
  return (
    <>
      <PageHeader title="Approvals" description="Approving never schedules or publishes a post." />
      {items.length ? (
        <ul className="grid gap-5">
          {items.map((c) => (
            <li key={c.id} className="grid gap-5 rounded-2xl border p-5 md:grid-cols-[14rem_minmax(0,1fr)]">
              <Artwork media={c.media} alt={c.media ? `Image for ${c.title}` : ""} className="aspect-3/2 w-full" />
              <div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={c.status} />
                  <CategoryBadge category={c.category} />
                </div>
                <h2 className="mt-3 text-xl font-bold">
                  <Link href={`/content/${c.id}`} className="hover:underline">
                    {c.title}
                  </Link>
                </h2>
                <dl className="mt-3 grid gap-3 text-sm lg:grid-cols-2">
                  <div>
                    <dt className="font-semibold">Question</dt>
                    <dd>{c.question}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Answer</dt>
                    <dd>{c.answer}</dd>
                  </div>
                  <div className="lg:col-span-2">
                    <dt className="font-semibold">Caption</dt>
                    <dd className="whitespace-pre-line">{c.caption}</dd>
                    <dd className="mt-1 font-semibold text-olive">{c.hashtags.join(" ")}</dd>
                  </div>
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
