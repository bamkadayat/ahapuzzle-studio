import { Copy, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Artwork } from "@/components/content/artwork";
import { StatusActions } from "@/components/content/status-actions";
import { WorkflowSteps } from "@/components/content/workflow-steps";
import { CategoryBadge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SampleAction } from "@/components/ui/sample-action";
import { formatDateTime } from "@/lib/dates";
import { DIFFICULTY_LABEL, PUZZLE_TYPE_LABEL } from "@/lib/domain";
import { editRule } from "@/lib/workflow";
import { getContent, getTimeZone } from "@/server/data/content";

export async function generateMetadata({ params }: PageProps<"/content/[id]">): Promise<Metadata> {
  const content = await getContent((await params).id);
  return { title: content?.title ?? "Not found" };
}

export default async function ContentDetailPage({ params }: PageProps<"/content/[id]">) {
  const [content, timeZone] = await Promise.all([getContent((await params).id), getTimeZone()]);
  if (!content) notFound();

  const dates = [
    ["Created", content.createdAt],
    ["Updated", content.updatedAt],
    ["Approved", content.approvedAt],
    ["Scheduled for", content.scheduledAt],
    ["Published", content.publishedAt],
  ] as const;

  return (
    <>
      <PageHeader title={content.title}>
        {editRule(content.status) !== "locked" && (
          <Link href={`/content/${content.id}/edit`} className={buttonClass("secondary")}>
            <Pencil aria-hidden className="size-4" /> Edit
          </Link>
        )}
        <Link href={`/content/new?from=${content.id}`} className={buttonClass("secondary")}>
          <Copy aria-hidden className="size-4" /> Duplicate
        </Link>
        <SampleAction label="Delete" confirmLabel="Delete content" title={`Delete “${content.title}”?`} variant="secondary">
          This can&apos;t be undone. Its image stays in the image library.
        </SampleAction>
      </PageHeader>

      <Card title="Status" action={<StatusBadge status={content.status} />}>
        <WorkflowSteps status={content.status} />
        <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
          <StatusActions content={content} timeZone={timeZone} />
        </div>
      </Card>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-5">
          <Card title="Puzzle">
            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
              <CategoryBadge category={content.category} />
              <span>
                {PUZZLE_TYPE_LABEL[content.type]} · {DIFFICULTY_LABEL[content.difficulty]}
              </span>
            </div>
            <h3 className="text-sm font-semibold">Question</h3>
            <p className="mt-1 text-lg">{content.question}</p>
            {content.options.length > 0 && (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {content.options.map((o, i) => (
                  <li key={i} className={`rounded-xl border px-3 py-2 text-sm ${o.isCorrect ? "border-olive bg-olive/20 font-semibold" : ""}`}>
                    {String.fromCharCode(65 + i)}. {o.text}
                    {o.isCorrect && " (correct)"}
                  </li>
                ))}
              </ul>
            )}
            <h3 className="mt-5 text-sm font-semibold">Answer</h3>
            <p className="mt-1">{content.answer || "Not written yet"}</p>
            <h3 className="mt-5 text-sm font-semibold">Explanation</h3>
            <p className="mt-1">{content.explanation || "Not written yet"}</p>
          </Card>
          <Card title="Caption">
            <p className="text-sm whitespace-pre-line">{content.caption || "Not written yet"}</p>
            {content.hashtags.length > 0 && <p className="mt-3 text-sm font-semibold text-olive">{content.hashtags.join(" ")}</p>}
          </Card>
        </div>
        <div className="grid gap-5">
          <Card title="Image">
            <Artwork media={content.media} alt={`Image for ${content.title}`} className="aspect-3/2 w-full" />
            {content.media && <p className="mt-3 text-sm wrap-anywhere">{content.media.fileName}</p>}
          </Card>
          <Card title={`Dates (${timeZone})`}>
            <dl className="space-y-2 text-sm">
              {dates.map(
                ([label, date]) =>
                  date && (
                    <div key={label} className="flex flex-wrap justify-between gap-x-4">
                      <dt>{label}</dt>
                      <dd className="font-semibold">{formatDateTime(date, timeZone)}</dd>
                    </div>
                  ),
              )}
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
