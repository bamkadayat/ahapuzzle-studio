import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, LegalPage, Section, linkClass } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "User Data Deletion",
  description: "How to disconnect Facebook from AhaPuzzle Studio and have your data deleted.",
  robots: { index: true, follow: true },
};

export default function DataDeletionPage() {
  return (
    <LegalPage
      title="User Data Deletion"
      intro="You can disconnect AhaPuzzle Studio from Facebook at any time, and ask us to delete the data we received from Facebook. You don't need an account in our app to ask."
    >
      <Section title="If you are the administrator">
        <p>
          Open <strong>Settings</strong> in AhaPuzzle Studio and select <strong>Disconnect Facebook</strong>. This deletes the
          stored tokens, the Facebook ID and the Page details at once, and withdraws the app&apos;s permission on Facebook.
        </p>
      </Section>

      <Section title="1. Disconnect the app on Facebook">
        <ol>
          <li>
            Sign in to Facebook and open{" "}
            <a href="https://www.facebook.com/settings?tab=applications" className={linkClass}>
              Apps and Websites
            </a>{" "}
            in your settings. If the app isn&apos;t there, look under Business Integrations.
          </li>
          <li>Find the AhaPuzzle app and select <strong>Remove</strong>.</li>
          <li>Confirm.</li>
        </ol>
        <p>
          This withdraws the app&apos;s permission, so it can no longer use your account or Page. It doesn&apos;t delete what we
          already stored. For that, continue with step 2. Facebook may change the names of these menus.
        </p>
      </Section>

      <Section title="2. Ask us to delete your data">
        <p>
          Send an email to <ContactEmail /> with the subject <strong>&ldquo;Delete my Facebook data&rdquo;</strong>. Include:
        </p>
        <ul>
          <li>your name as shown on Facebook</li>
          <li>the name or link of the Facebook Page you connected, if any</li>
        </ul>
        <p>
          Never send us a password or access token. We may ask a question to make sure that the request comes from you.
        </p>
      </Section>

      <Section title="What happens next">
        <ul>
          <li>We confirm by email that we have your request.</li>
          <li>We delete the data as soon as reasonably possible, and within 30 days.</li>
          <li>We email you when it is done. If the law requires us to keep something, we tell you what and why.</li>
        </ul>
      </Section>

      <Section title="What we delete">
        <ul>
          <li>the ID that Facebook created for you in this app</li>
          <li>the stored access tokens</li>
          <li>the details of your connected Pages</li>
          <li>the post IDs and links we received from Facebook</li>
        </ul>
        <p>Copies in our providers&apos; backups can remain for a limited time before they are overwritten.</p>
      </Section>

      <Section title="What stays on Facebook">
        <p>
          Posts that were already published stay on the Facebook Page, because they belong to the Page. Someone who manages
          the Page can delete them on Facebook.
        </p>
        <p>
          Read our{" "}
          <Link href="/privacy" className={linkClass}>
            Privacy Policy
          </Link>{" "}
          to see what we store and why.
        </p>
      </Section>
    </LegalPage>
  );
}
