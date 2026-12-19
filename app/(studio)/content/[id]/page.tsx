import { Copy, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublishingCard } from "@/components/facebook/publishing-card";
import { ActivityList } from "@/components/content/activity-list";
import { ScriptView } from "@/components/content/script-view";
import { StatusActions } from "@/components/content/status-actions";
import { LargeImage } from "@/components/content/thumbnail";
import { ReelVideo } from "@/components/media/reel-video";
import { formatBytes } from "@/lib/format";
import { formatDuration } from "@/lib/videos";
import { WorkflowSteps } from "@/components/content/workflow-steps";
import { CategoryBadge, StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateTime } from "@/lib/dates";
import { FORMAT_LABEL, LANGUAGE_LABEL } from "@/lib/domain";
import { DELETABLE, editRule } from "@/lib/workflow";
import { deleteContentAction } from "@/server/content/actions";
import { deleteEverywhereAction } from "@/server/facebook/publish-actions";
import { getContent, getFacebookStatus, getOriginal, getPublishing, getTimeZone, listContentActivity } from "@/server/data/content";

export async function generateMetadata({ params }: PageProps<"/content/[id]">): Promise<Metadata> {
  const content = await getContent((await params).id);
  return { title: content?.title ?? "Not found" };
}

export default async function ContentDetailPage({ params }: PageProps<"/content/[id]">) {
  const { id } = await params;
  const [content, timeZone, activity, original, publishing, facebook] = await Promise.all([
    getContent(id),
    getTimeZone(),
    listContentActivity(id),
    getOriginal(id),
    getPublishing(id),
    getFacebookStatus(),
  ]);
  if (!content) notFound();

  const dates = [
    ["Created", content.createdAt],
    ["Updated", content.updatedAt],
    ["Approved", content.approvedAt],
  ] as const;

  const sending = publishing.open !== null;
  return (
    <>
      <PageHeader title={content.title}>
        {/* While something is on its way to Facebook, nothing may change. The Facebook card explains what's happening. */}
        {editRule(content.status) !== "locked" && !sending && (
          <Link href={`/content/${content.id}/edit`} className={buttonClass("secondary")}>
            <Pencil aria-hidden className="size-4" /> Edit
          </Link>
        )}
        <Link href={`/content/new?from=${content.id}`} className={buttonClass("secondary")}>
          <Copy aria-hidden className="size-4" /> Duplicate
        </Link>
        {content.status === "PUBLISHED" && publishing.open === null && (
          <ConfirmButton
            label="Delete"
            title={`Delete “${content.title}”?`}
            confirmLabel="Delete from Facebook and Studio"
            busyLabel="Deleting…"
            variant="secondary"
            action={deleteEverywhereAction}
            request={{ id: content.id }}
            goTo="/content"
          >
            It&apos;s published, so the post is deleted on {facebook.pageName ?? "Facebook"} first, with its likes and comments. Then
            this item is deleted here. The activity log keeps a line with the title. This can&apos;t be undone. If Facebook
            doesn&apos;t confirm, nothing is deleted.
          </ConfirmButton>
        )}
        {DELETABLE.includes(content.status) && !sending && (
          <ConfirmButton
            label="Delete"
            title={`Delete “${content.title}”?`}
            confirmLabel="Delete content"
            busyLabel="Deleting…"
            variant="secondary"
            action={deleteContentAction}
            request={{ id: content.id }}
            goTo="/content"
          >
            This can&apos;t be undone.
          </ConfirmButton>
        )}
      </PageHeader>

      <Card title="Status" action={<StatusBadge status={content.status} />}>
        <WorkflowSteps status={content.status} />
        <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
          <StatusActions
            content={content}
            timeZone={timeZone}
            publish={{ pageName: facebook.state === "connected" ? facebook.pageName : null, busy: publishing.open !== null, scheduledAt: publishing.scheduled?.at ?? null }}
          />
        </div>
      </Card>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-5">
          <Card title="Post text">
            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
              <CategoryBadge category={content.category} />
              <span>
                {LANGUAGE_LABEL[content.language]} · {FORMAT_LABEL[content.format]}
              </span>
            </div>
            <p className="text-sm whitespace-pre-line">{content.caption || "No caption yet"}</p>
            {content.hashtags && <p className="mt-3 text-sm font-semibold text-olive">{content.hashtags}</p>}
          </Card>
          {/* Not posted. Shown only when filled in, for example by a ChatGPT import. */}
          {(content.question || content.options.length > 0 || content.answer || content.explanation) && (
            <Card title="Puzzle details">
              {content.question && <p className="text-lg">{content.question}</p>}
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
              {content.answer && (
                <>
                  <h3 className="mt-5 text-sm font-semibold">Answer</h3>
                  <p className="mt-1">{content.answer}</p>
                </>
              )}
              {content.explanation && (
                <>
                  <h3 className="mt-5 text-sm font-semibold">Explanation</h3>
                  <p className="mt-1">{content.explanation}</p>
                </>
              )}
            </Card>
          )}
          {content.format === "REEL" && content.script && (
            <Card title="Reel script">
              <ScriptView script={content.script} />
            </Card>
          )}
        </div>
        <div className="grid gap-5">
          {content.format === "REEL" ? (
            <Card title="Video">
              {content.video ? (
                <>
                  <ReelVideo video={content.video} className="mx-auto max-h-[32rem] w-auto" />
                  <p className="mt-3 text-sm wrap-anywhere">
                    {content.video.fileName}, {formatDuration(content.video.durationMs)}, {content.video.width} × {content.video.height},{" "}
                    {formatBytes(content.video.sizeBytes)}
                  </p>
                </>
              ) : (
                <p className="text-sm">No video yet. Select Edit to add one.</p>
              )}
            </Card>
          ) : (
            <Card title="Image">
              <LargeImage category={content.category} image={content.image} title={content.title} />
              <p className="mt-3 text-sm wrap-anywhere">
                {content.image ? content.image.fileName : "No image yet. Select Edit to add one."}
              </p>
            </Card>
          )}
          <PublishingCard publishing={publishing} pageName={facebook.pageName ?? "your Page"} timeZone={timeZone} />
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
          <Card title="History">
            <ActivityList items={activity} timeZone={timeZone} showTitle={false} />
          </Card>
          {original && (
            <Card title="Original from ChatGPT">
              <details className="text-sm">
                <summary className="cursor-pointer rounded-lg py-2 font-semibold text-olive">Show what ChatGPT sent</summary>
                <p className="mt-2">Your edits don&apos;t change this copy.</p>
                <pre className="mt-3 max-h-96 overflow-auto rounded-xl border p-3 text-xs wrap-anywhere whitespace-pre-wrap">{original}</pre>
              </details>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
