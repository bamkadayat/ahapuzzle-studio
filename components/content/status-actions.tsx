import { ListTodo } from "lucide-react";
import Link from "next/link";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { ScheduleButton } from "@/components/facebook/schedule-button";
import type { Content, Status } from "@/lib/domain";
import { formatList } from "@/lib/format";
import { postText, reelText } from "@/lib/post-text";
import { ReelVideo } from "@/components/media/reel-video";
import { cancelScheduleAction, publishAction, removeAction } from "@/server/facebook/publish-actions";
import { LargeImage } from "./thumbnail";
import { canStep, canTransition, missingForReview, type ApprovalStep } from "@/lib/workflow";
import { takeStepAction } from "@/server/content/actions";

type Post = Pick<
  Content,
  "id" | "title" | "category" | "format" | "script" | "status" | "updatedAt" | "type" | "question" | "options" | "answer" | "caption" | "hashtags" | "image" | "video"
>;

function PublishButton({ content, pageName }: { content: Post; pageName: string | null }) {
  const note = "flex w-full gap-2 rounded-xl bg-clay/25 p-3 text-sm font-medium";
  if (!pageName)
    return (
      <p className={note}>
        <span>
          To publish, connect Facebook in{" "}
          <Link href="/settings" className="font-semibold underline">
            Settings
          </Link>
          .
        </span>
      </p>
    );
  return (
    <ConfirmButton
      label="Publish to Facebook"
      title={`Publish on ${pageName} now?`}
      confirmLabel="Publish now"
      busyLabel={content.format === "REEL" ? "Sending…" : "Publishing…"}
      action={publishAction}
      request={{ id: content.id, version: content.updatedAt }}
    >
      {content.format === "REEL"
        ? "Facebook fetches the video and processes it, which takes about a minute. Then everyone who follows the Page can see it."
        : "Everyone who follows the Page can see it at once."}{" "}
      You can remove it later with Remove from Facebook. This is exactly what will be posted:
      <PostPreview content={content} />
    </ConfirmButton>
  );
}

/** The image and the exact text Facebook gets. */
function PostPreview({ content }: { content: Post }) {
  if (content.format === "REEL")
    return (
      <>
        {content.video && <ReelVideo video={content.video} className="mt-4 max-h-72" />}
        <blockquote className="mt-4 max-h-48 overflow-y-auto rounded-xl border p-3 wrap-anywhere whitespace-pre-line">{reelText(content)}</blockquote>
      </>
    );
  return (
    <>
      {content.image && (
        <div className="mt-4 max-w-56">
          <LargeImage category={content.category} image={content.image} title={content.title} />
        </div>
      )}
      <blockquote className="mt-4 max-h-48 overflow-y-auto rounded-xl border p-3 wrap-anywhere whitespace-pre-line">{postText(content)}</blockquote>
    </>
  );
}

/** Shows only the status changes the workflow allows from here. */
/** Where publishing would go. Left out where publishing isn't offered, such as the approval queue. */
export type PublishTarget = { pageName: string | null; busy: boolean; scheduledAt: Date | null };

export function StatusActions({ content, timeZone, publish }: { content: Post; timeZone: string; publish?: PublishTarget }) {
  // Nothing may change until Facebook's answer is known. The Facebook card explains what to do.
  if (publish?.busy) return null;
  const can = (to: Status) => canTransition(content.status, to);
  const scheduled = content.status === "SCHEDULED";
  const missing = missingForReview(content);
  const step = (to: ApprovalStep) => ({
    action: takeStepAction,
    request: { id: content.id, version: content.updatedAt, to },
  });
  return (
    <>
      {content.status === "IDEA" && (
        <ConfirmButton label="Start draft" title="Turn this idea into a draft?" {...step("DRAFT")}>
          You can then finish it and send it for review.
        </ConfirmButton>
      )}
      {(canStep(content.status, "READY_FOR_REVIEW") || canStep(content.status, "APPROVED")) && missing.length > 0 && (
        <p className="flex w-full gap-2 rounded-xl bg-clay/25 p-3 text-sm font-medium">
          <ListTodo aria-hidden className="size-5 shrink-0" />
          <span>
            Before {content.status === "DRAFT" ? "review" : "approval"}, add {formatList(missing)}.
          </span>
        </p>
      )}
      {canStep(content.status, "READY_FOR_REVIEW") && missing.length === 0 && (
        <ConfirmButton label="Send for review" title="Send for review?" {...step("READY_FOR_REVIEW")}>
          It will appear in the approval queue.
        </ConfirmButton>
      )}
      {canStep(content.status, "APPROVED") && missing.length === 0 && (
        <ConfirmButton
          label="Approve"
          accessibleLabel={`Approve ${content.title}`}
          title={`Approve “${content.title}”?`}
          busyLabel="Approving…"
          {...step("APPROVED")}
        >
          Solve the puzzle yourself first, because Studio doesn&apos;t check the answer. Approving does not schedule or publish it.
          <PostPreview content={content} />
        </ConfirmButton>
      )}
      {can("SCHEDULED") && publish?.pageName && (
        <ScheduleButton contentId={content.id} version={content.updatedAt} pageName={publish.pageName} timeZone={timeZone}>
          <PostPreview content={content} />
        </ScheduleButton>
      )}
      {scheduled && publish?.pageName && publish.scheduledAt && (
        <ScheduleButton contentId={content.id} current={publish.scheduledAt} pageName={publish.pageName} timeZone={timeZone} />
      )}
      {content.status === "PUBLISHED" && publish && (
        <ConfirmButton
          label="Remove from Facebook"
          title={`Remove this post from ${publish.pageName ?? "Facebook"}?`}
          confirmLabel="Remove from Facebook"
          busyLabel="Removing…"
          variant="secondary"
          action={removeAction}
          request={{ id: content.id }}
        >
          The post is deleted on the Page, with its likes and comments. Studio keeps this item and sets it back to Approved, so
          you can edit it and publish it again. If you already deleted it on Facebook, this records that.
        </ConfirmButton>
      )}
      {/* Scheduled posts are published by Facebook, so publishing now would post it twice. */}
      {content.status === "APPROVED" && publish && <PublishButton content={content} pageName={publish.pageName} />}
      {scheduled && publish?.pageName && (
        <ConfirmButton
          label="Cancel schedule"
          title="Cancel this scheduled post?"
          confirmLabel="Yes, cancel it"
          busyLabel="Cancelling…"
          variant="secondary"
          action={cancelScheduleAction}
          request={{ id: content.id }}
        >
          It&apos;s taken off Facebook&apos;s schedule and goes back to Approved, so you can schedule or publish it again.
        </ConfirmButton>
      )}
      {content.status !== "IDEA" && canStep(content.status, "DRAFT") && (
        <ConfirmButton
          label="Return to draft"
          accessibleLabel={`Return ${content.title} to draft`}
          title="Return this to draft?"
          variant="secondary"
          {...step("DRAFT")}
        >
          It will need approval again before it can be scheduled or published.
        </ConfirmButton>
      )}
    </>
  );
}
