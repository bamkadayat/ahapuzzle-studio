import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, FacebookNotice, LegalPage, Section, linkClass } from "@/components/legal/legal-page";
import { OPERATOR } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms for using AhaPuzzle Studio.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro={`These terms apply when you use AhaPuzzle Studio, operated by ${OPERATOR}. By using the app, you agree to them.`}
    >
      <FacebookNotice />

      <Section title="What the app does">
        <p>
          AhaPuzzle Studio is a private tool for creating puzzles, approving them, and publishing them on a connected Facebook
          Page. Only the administrator can sign in. There is no public registration.
        </p>
      </Section>

      <Section title="Your account">
        <p>
          Keep your password private, and tell us as soon as you can if you think someone else has used your account. You are
          responsible for what is done with your account.
        </p>
      </Section>

      <Section title="Connecting Facebook">
        <ul>
          <li>Connect only a Page that you are allowed to manage.</li>
          <li>
            When you connect, you allow the app to publish the posts you approve and confirm, and to read their results. It
            uses Facebook Login and Meta&apos;s Graph API to do this.
          </li>
          <li>
            You must also follow{" "}
            <a href="https://www.facebook.com/legal/terms" className={linkClass}>
              Facebook&apos;s terms
            </a>{" "}
            and{" "}
            <a href="https://transparency.meta.com/policies/community-standards/" className={linkClass}>
              Community Standards
            </a>
            .
          </li>
          <li>
            You can{" "}
            <Link href="/data-deletion" className={linkClass}>
              disconnect Facebook
            </Link>{" "}
            at any time.
          </li>
        </ul>
        <p>AhaPuzzle Studio isn&apos;t owned, sponsored or endorsed by Meta.</p>
      </Section>

      <Section title="Your content">
        <p>
          You keep your rights to the content you add. You let us store and process it as needed to run the app and publish
          what you confirm. Make sure you have the right to use the text and images you publish.
        </p>
      </Section>

      <Section title="What isn't allowed">
        <ul>
          <li>breaking the law or other people&apos;s rights</li>
          <li>publishing spam, or harmful or misleading content</li>
          <li>trying to get around the app&apos;s security or access someone else&apos;s data</li>
          <li>disrupting the app or the services it relies on</li>
        </ul>
      </Section>

      <Section title="Availability">
        <p>
          We provide the app as it is. It depends on other services, including Facebook, and can be changed, interrupted or
          stopped. We don&apos;t promise that every post will be published on time or without errors, so check important posts on
          Facebook.
        </p>
      </Section>

      <Section title="Liability">
        <p>
          As far as the law allows, we aren&apos;t liable for indirect losses from using the app, such as lost income, reach or
          data. These terms don&apos;t limit rights or liability that the law says can&apos;t be limited.
        </p>
      </Section>

      <Section title="Ending use">
        <p>
          You can stop using the app at any time. We may suspend access if these terms are broken or if it is needed to protect
          the app or other people.
        </p>
      </Section>

      <Section title="Law and changes">
        <p>
          Norwegian law applies to these terms. This doesn&apos;t take away consumer rights you have in the country where you
          live. We will update this page and its date when the terms change.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Write to <ContactEmail />. Our{" "}
          <Link href="/privacy" className={linkClass}>
            Privacy Policy
          </Link>{" "}
          explains how we use information.
        </p>
      </Section>
    </LegalPage>
  );
}
