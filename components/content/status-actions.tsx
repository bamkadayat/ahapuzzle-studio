import { ListTodo } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PreviewAction } from "@/components/ui/preview-action";
import { inputClass, labelClass } from "@/components/ui/field";
import type { Content, Status } from "@/lib/domain";
import { formatList } from "@/lib/format";
import { canStep, canTransition, missingForReview, type ApprovalStep } from "@/lib/workflow";
import { takeStepAction } from "@/server/content/actions";

type Post = Pick<
  Content,
  "id" | "title" | "format" | "script" | "status" | "updatedAt" | "type" | "question" | "options" | "answer" | "caption" | "hashtags" | "image"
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
export function StatusActions({ content, timeZone }: { content: Post; timeZone: string }) {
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
      {can("PUBLISHED") && (
        <PreviewAction label="Mark as published" title="Is this post live?" variant="secondary">
          Publish it in Metricool first. Then paste the post link here to confirm.
          <div className="mt-4">
            <label htmlFor={`url-${content.id}`} className={labelClass}>
              Post link
            </label>
            <input id={`url-${content.id}`} type="url" placeholder="https://" className={inputClass} />
          </div>
        </PreviewAction>
      )}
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
