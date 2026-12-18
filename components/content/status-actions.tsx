import { ListTodo } from "lucide-react";
import Link from "next/link";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PreviewAction } from "@/components/ui/preview-action";
import { inputClass, labelClass } from "@/components/ui/field";
import type { Content, Status } from "@/lib/domain";
import { formatList } from "@/lib/format";
import { postText } from "@/lib/post-text";
import { deleteEverywhereAction, publishAction, removeAction } from "@/server/facebook/publish-actions";
import { LargeImage } from "./thumbnail";
import { canStep, canTransition, missingForReview, type ApprovalStep } from "@/lib/workflow";
import { takeStepAction } from "@/server/content/actions";

type Post = Pick<
  Content,
  "id" | "title" | "category" | "format" | "script" | "status" | "updatedAt" | "type" | "question" | "options" | "answer" | "caption" | "hashtags" | "image" | "video"
>;

function DateTimeField({ id, timeZone }: { id: string; timeZone: string }) {
  return (
    <div className="mt-4">
      <label htmlFor={id} className={labelClass}>
        Date and time ({timeZone})
      </label>
      <input id={id} type="datetime-local" className={inputClass} />
    </div>
  );
}

function PublishButton({ content, pageName }: { content: Post; pageName: string | null }) {
  const note = "flex w-full gap-2 rounded-xl bg-clay/25 p-3 text-sm font-medium";
  if (content.format === "REEL")
    return <p className={note}>Reels can be published once video upload is added.</p>;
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
      busyLabel="Publishing…"
      action={publishAction}
      request={{ id: content.id, version: content.updatedAt }}
    >
      Everyone who follows the Page can see it at once. You can only remove it on Facebook. This is exactly what will be posted:
      {content.image && (
        <div className="mt-4 max-w-56">
          <LargeImage category={content.category} image={content.image} title={content.title} />
        </div>
      )}
      <blockquote className="mt-4 max-h-48 overflow-y-auto rounded-xl border p-3 wrap-anywhere whitespace-pre-line">{postText(content)}</blockquote>
    </ConfirmButton>
  );
}

function FinalPost({ content }: { content: Post }) {
  return (
    <blockquote className="mt-4 max-h-48 overflow-y-auto rounded-xl border p-3 whitespace-pre-line">
      {content.caption}
      {"\n\n"}
      {content.hashtags}
    </blockquote>
  );
}

/** Shows only the status changes the workflow allows from here. */
/** Where publishing would go. Left out where publishing isn't offered, such as the approval queue. */
export type PublishTarget = { pageName: string | null; busy: boolean };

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
          <FinalPost content={content} />
        </ConfirmButton>
      )}
      {(can("SCHEDULED") || scheduled) && (
        <PreviewAction
          label={scheduled ? "Change date" : "Schedule"}
          confirmLabel={scheduled ? "Confirm new date" : "Confirm schedule"}
          title={scheduled ? "Change the publishing date?" : `Schedule “${content.title}”?`}
        >
          Check the final text, then choose when it should go out.
          <FinalPost content={content} />
          <DateTimeField id={`date-${content.id}`} timeZone={timeZone} />
        </PreviewAction>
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
      {content.status === "PUBLISHED" && publish && (
        <ConfirmButton
          label="Delete everywhere"
          title={`Delete “${content.title}” everywhere?`}
          confirmLabel="Delete everywhere"
          busyLabel="Deleting…"
          variant="secondary"
          action={deleteEverywhereAction}
          request={{ id: content.id }}
          goTo="/content"
        >
          The post is deleted on {publish.pageName ?? "Facebook"}, with its likes and comments, and this item is deleted in Studio with
          its history. The activity log keeps a line with the title. This can&apos;t be undone. If Facebook doesn&apos;t confirm,
          nothing is deleted.
        </ConfirmButton>
      )}
      {can("PUBLISHED") && publish && <PublishButton content={content} pageName={publish.pageName} />}
      {scheduled && (
        <PreviewAction
          label="Cancel schedule"
          confirmLabel="Yes, cancel the schedule"
          title="Cancel this scheduled post?"
          variant="secondary"
        >
          It goes back to Approved. If you already scheduled it in Metricool, remove it there too.
        </PreviewAction>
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
