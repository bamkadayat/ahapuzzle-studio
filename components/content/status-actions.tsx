import { SampleAction } from "@/components/ui/sample-action";
import { inputClass, labelClass } from "@/components/ui/field";
import type { Content, Status } from "@/lib/domain";
import { canTransition } from "@/lib/workflow";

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

function FinalPost({ content }: { content: Content }) {
  return (
    <blockquote className="mt-4 max-h-48 overflow-y-auto rounded-xl border p-3 whitespace-pre-line">
      {content.caption}
      {"\n\n"}
      {content.hashtags.join(" ")}
    </blockquote>
  );
}

/** Shows only the status changes the workflow allows from here. */
export function StatusActions({ content, timeZone }: { content: Content; timeZone: string }) {
  const can = (to: Status) => canTransition(content.status, to);
  const scheduled = content.status === "SCHEDULED";
  return (
    <>
      {content.status === "IDEA" && can("DRAFT") && (
        <SampleAction label="Start draft" title="Turn this idea into a draft?">
          You can then add the answer, caption and image.
        </SampleAction>
      )}
      {can("READY_FOR_REVIEW") && (
        <SampleAction label="Send for review" title="Send for review?">
          It will appear in the approval queue.
        </SampleAction>
      )}
      {content.status === "READY_FOR_REVIEW" && can("APPROVED") && (
        <SampleAction label="Approve" title={`Approve “${content.title}”?`}>
          Approving does not schedule or publish it. Check the final text:
          <FinalPost content={content} />
        </SampleAction>
      )}
      {(can("SCHEDULED") || scheduled) && (
        <SampleAction
          label={scheduled ? "Change date" : "Schedule"}
          confirmLabel={scheduled ? "Confirm new date" : "Confirm schedule"}
          title={scheduled ? "Change the publishing date?" : `Schedule “${content.title}”?`}
        >
          Check the final text, then choose when it should go out.
          <FinalPost content={content} />
          <DateTimeField id={`date-${content.id}`} timeZone={timeZone} />
        </SampleAction>
      )}
      {can("PUBLISHED") && (
        <SampleAction label="Mark as published" title="Is this post live?" variant="secondary">
          Publish it in Metricool first. Then paste the post link here to confirm.
          <div className="mt-4">
            <label htmlFor={`url-${content.id}`} className={labelClass}>
              Post link
            </label>
            <input id={`url-${content.id}`} type="url" placeholder="https://" className={inputClass} />
          </div>
        </SampleAction>
      )}
      {scheduled && (
        <SampleAction
          label="Cancel schedule"
          confirmLabel="Yes, cancel the schedule"
          title="Cancel this scheduled post?"
          variant="secondary"
        >
          It goes back to Approved. If you already scheduled it in Metricool, remove it there too.
        </SampleAction>
      )}
      {content.status !== "IDEA" && can("DRAFT") && (
        <SampleAction label="Return to draft" title="Return this to draft?" variant="secondary">
          It will need approval again before it can be scheduled or published.
        </SampleAction>
      )}
    </>
  );
}
