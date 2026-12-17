import { CircleCheck, TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { formatDateTime } from "@/lib/dates";
import { getFacebookStatus, listFacebookPages } from "@/server/data/content";
import { checkFacebookAction, disconnectFacebookAction } from "@/server/facebook/actions";
import { ConnectButton } from "./connect-button";
import { PageChooser } from "./page-chooser";

const NOTICE = {
  connected: { good: true, text: "Facebook is connected." },
  works: { good: true, text: "The connection works." },
  disconnected: { good: true, text: "Facebook is disconnected, and its data was deleted from this app." },
  unconfirmed: {
    good: false,
    text: "The Facebook data was deleted from this app, but Facebook didn't confirm. Also remove the app in your Facebook settings, under Business Integrations or Apps and Websites.",
  },
  refused: { good: false, text: "Facebook no longer accepts this connection. Connect again." },
  cancelled: { good: false, text: "You cancelled on Facebook. Nothing was changed." },
  invalid: { good: false, text: "This login link was old or not started here, so it was refused. Try again." },
  permissions: { good: false, text: "Facebook didn't give all the permissions. Connect again and allow all of them." },
  failed: { good: false, text: "Facebook didn't complete the login. Try again in a minute." },
} as const;
export const NOTICES = Object.keys(NOTICE) as (keyof typeof NOTICE)[];

export async function FacebookCard({ notice, timeZone }: { notice?: keyof typeof NOTICE; timeZone: string }) {
  const status = await getFacebookStatus();
  const pages = status.state === "choosing" ? await listFacebookPages() : null;
  const message = notice && NOTICE[notice];
  return (
    <Card title="Facebook">
      <div className="grid gap-4 text-sm">
        {message && (
          <p role="status" className={`flex gap-2 rounded-xl p-3 font-medium ${message.good ? "bg-olive/15" : "border border-copper"}`}>
            {message.good ? (
              <CircleCheck aria-hidden className="size-5 shrink-0" />
            ) : (
              <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" />
            )}
            {message.text}
          </p>
        )}

        {status.state === "none" && (
          <>
            <p>Connect the Page where your posts should appear. Connecting doesn&apos;t publish anything.</p>
            <ConnectButton label="Connect Facebook" />
          </>
        )}

        {status.state === "choosing" && (
          <>
            {pages && pages.length > 0 && <PageChooser pages={pages} />}
            {pages && pages.length === 0 && (
              <p>Facebook shared no Page that you can post to. Connect again and select your Page.</p>
            )}
            {!pages && <p>We couldn&apos;t load your Pages. Reload this page, or connect again.</p>}
            <div className="flex flex-wrap gap-2">
              <ConnectButton label="Connect again" variant="secondary" />
              <DisconnectButton />
            </div>
          </>
        )}

        {(status.state === "connected" || status.state === "reconnect") && (
          <>
            <dl className="grid gap-2">
              <div>
                <dt className="font-semibold">Page</dt>
                <dd className="wrap-anywhere">{status.pageName}</dd>
              </div>
              <div>
                <dt className="font-semibold">Status</dt>
                <dd>{status.state === "connected" ? "Connected" : "Needs reconnecting"}</dd>
              </div>
              {status.expiresAt && (
                <div>
                  <dt className="font-semibold">Connect again before</dt>
                  <dd>{formatDateTime(status.expiresAt, timeZone)}</dd>
                </div>
              )}
              {status.checkedAt && (
                <div>
                  <dt className="font-semibold">Last checked</dt>
                  <dd>{formatDateTime(status.checkedAt, timeZone)}</dd>
                </div>
              )}
            </dl>
            <div className="flex flex-wrap gap-2">
              <ConnectButton
                label={status.state === "connected" ? "Change Page" : "Connect again"}
                variant={status.state === "connected" ? "secondary" : "primary"}
              />
              <ConfirmButton
                label="Check connection"
                title="Check the connection?"
                busyLabel="Checking…"
                variant="secondary"
                action={checkFacebookAction}
                request={undefined}
              >
                This asks Facebook whether the app may still post to {status.pageName}. It doesn&apos;t publish anything.
              </ConfirmButton>
              <DisconnectButton />
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function DisconnectButton() {
  return (
    <ConfirmButton
      label="Disconnect Facebook"
      title="Disconnect Facebook?"
      busyLabel="Disconnecting…"
      variant="secondary"
      action={disconnectFacebookAction}
      request={undefined}
    >
      This deletes the Facebook data stored in this app and withdraws its permission. Posts that are already published stay on
      your Page.
    </ConfirmButton>
  );
}
