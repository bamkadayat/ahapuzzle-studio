import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { publishError } from "@/lib/post-text";
import type { Publishing } from "@/server/facebook/publish";
import { SettleForm } from "./settle-form";

export function PublishingCard({ publishing, pageName, timeZone }: { publishing: Publishing; pageName: string; timeZone: string }) {
  const { published, open, lastError } = publishing;
  if (!published && !open && !lastError) return null;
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
        {open?.state === "running" && <p role="status">Being published now. Reload this page in a minute to see the result.</p>}
        {open?.state === "unclear" && <SettleForm attemptId={open.id} pageName={pageName} />}
        {!published && !open && lastError && (
          <p>
            The last attempt, {formatDateTime(lastError.at, timeZone)}, didn&apos;t work. {publishError(lastError.code)}
          </p>
        )}
      </div>
    </Card>
  );
}
