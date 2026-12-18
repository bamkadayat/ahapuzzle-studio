import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { publishError } from "@/lib/post-text";
import type { Publishing } from "@/server/facebook/publish";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { findLostScheduleAction } from "@/server/facebook/publish-actions";
import { ReelProgress } from "./reel-progress";
import { SettleForm } from "./settle-form";

export function PublishingCard({ publishing, pageName, timeZone }: { publishing: Publishing; pageName: string; timeZone: string }) {
  const { published, open, lastError, scheduled } = publishing;
  if (!published && !open && !lastError && !scheduled) return null;
  const lostSchedule = open?.state === "unclear" && open.scheduledFor !== null;
  return (
    <Card title="Facebook">
      <div className="grid gap-3 text-sm">
        {published && (
          <>
            <p>Published {formatDateTime(published.publishedAt, timeZone)}.</p>
            {published.url && (
              <a href={published.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 font-semibold text-olive hover:underline">
                View on Facebook <ExternalLink aria-hidden className="size-4" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
          </>
        )}
        {scheduled && (
          <p>
            Scheduled for <strong>{formatDateTime(scheduled.at, timeZone)}</strong>. Facebook publishes it on {pageName} then, even
            when Studio is closed. It shows as published here after that.
          </p>
        )}
        {open?.reel && <ReelProgress attemptId={open.id} step={open.reel} later={open.scheduledFor !== null} />}
        {open?.state === "running" && !open.reel && (
          <p role="status">
            {open.scheduledFor ? "Being scheduled now." : "Being published now."} Reload this page in a minute to see the result.
          </p>
        )}
        {lostSchedule && (
          <div className="grid gap-3">
            <p>
              Facebook didn&apos;t answer when this was scheduled for {formatDateTime(open.scheduledFor!, timeZone)}, so it may or may
              not be scheduled. Studio can look for it among {pageName}&apos;s scheduled posts.
            </p>
            <div>
              <ConfirmButton
                label="Check Facebook"
                title="Look for it on Facebook?"
                confirmLabel="Check now"
                busyLabel="Checking…"
                action={findLostScheduleAction}
                request={{ attemptId: open.id }}
              >
                If Facebook has it scheduled, it shows as Scheduled here. If not, it stays Approved and you can schedule it again.
              </ConfirmButton>
            </div>
          </div>
        )}
        {open?.state === "unclear" && !lostSchedule && <SettleForm attemptId={open.id} pageName={pageName} />}
        {!published && !open && lastError && (
          <p>
            The last attempt, {formatDateTime(lastError.at, timeZone)}, didn&apos;t work. {publishError(lastError.code)}
          </p>
        )}
      </div>
    </Card>
  );
}
