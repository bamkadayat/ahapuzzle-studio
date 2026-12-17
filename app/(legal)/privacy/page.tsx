import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, FacebookNotice, LegalPage, Section, linkClass } from "@/components/legal/legal-page";
import { OPERATOR } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What AhaPuzzle Studio stores, why, and how to have it deleted.",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="AhaPuzzle Studio is a private tool for preparing puzzles and publishing them on the AhaPuzzle Facebook Page. This policy explains what information it uses, why, and how you can have it deleted."
    >
      <FacebookNotice />

      <Section title="Who is responsible">
        <p>
          {OPERATOR}, operates AhaPuzzle Studio and decides how its data is used. Contact us at <ContactEmail />.
        </p>
        <p>The app has one administrator account. There is no public registration.</p>
      </Section>

      <Section title="Information we use">
        <h3 className="font-bold">Administrator account</h3>
        <ul>
          <li>The administrator&apos;s email address, and a hash of the password. We don&apos;t store the password itself.</li>
          <li>A sign-in cookie, and a hash of it in our database. The app needs this cookie to work.</li>
          <li>The puzzles, captions, images and settings saved in the app, and a log of changes to them.</li>
        </ul>
        <h3 className="pt-2 font-bold">Visitors</h3>
        <ul>
          <li>
            When someone tries to sign in, we store scrambled versions of the email address they typed and of their IP
            address. We use them only to limit password guessing.
          </li>
          <li>Our hosting provider processes technical data, such as IP addresses, to deliver the site and keep it secure.</li>
        </ul>
        <p>We don&apos;t use advertising or analytics cookies.</p>
      </Section>

      <Section title="Information from Facebook">
        <p>
          The administrator can connect a Facebook Page they manage through Facebook Login. Facebook shows the requested
          permissions, and nothing is shared until the administrator agrees. The app then uses Meta&apos;s Graph API to access:
        </p>
        <ul>
          <li>the Facebook user ID and name of the person who connects</li>
          <li>the names and IDs of the Pages they manage, and what they may do on each Page</li>
          <li>an access token for that person, and a Page access token for the chosen Page</li>
          <li>the IDs and links of posts published through the app</li>
          <li>totals for those posts, such as reach, views, reactions, comments and shares</li>
        </ul>
        <p>
          We never receive the Facebook password. We don&apos;t ask for private messages or friend lists.
        </p>
      </Section>

      <Section title="How we use and protect access tokens">
        <p>
          An access token lets the app act on a Page without the Facebook password. We use tokens only to publish what the
          administrator has approved and confirmed, and for related Page tasks: listing the Pages to choose from, checking the
          connection, and reading the results of published posts.
        </p>
        <ul>
          <li>Tokens are encrypted before they are stored in our database.</li>
          <li>Only our server uses them. They are never sent to the browser or written to logs.</li>
          <li>We send them only to Meta. We don&apos;t sell or share them.</li>
        </ul>
      </Section>

      <Section title="Why we use this information">
        <p>
          We use it to run the app, publish the posts the administrator asks for, show their results, and protect the app
          from misuse. We don&apos;t sell personal information or use it for advertising.
        </p>
      </Section>

      <Section title="Who else processes it">
        <ul>
          <li>
            <strong>Netlify</strong> hosts the app. Its servers for this app are in the United States.
          </li>
          <li>
            <strong>Turso</strong> hosts the database. It is located in Ireland.
          </li>
          <li>
            <strong>Cloudinary</strong> stores the images uploaded in the app. Anyone who has an image&apos;s link can open
            it.
          </li>
          <li>
            <strong>Meta</strong> receives the posts we publish and handles Facebook Login under{" "}
            <a href="https://www.facebook.com/privacy/policy/" className={linkClass}>
              its own privacy policy
            </a>
            .
          </li>
        </ul>
        <p>We may also share information when the law requires it.</p>
      </Section>

      <Section title="How long we keep it">
        <ul>
          <li>
            <strong>Facebook account, Page and token data:</strong> until Facebook is disconnected in the app or you ask us to
            delete it.
          </li>
          <li>
            <strong>Sign-in sessions:</strong> they stop working after 12 hours, or 30 days with &ldquo;Remember me&rdquo;. Expired
            ones are deleted at the next successful sign-in.
          </li>
          <li>
            <strong>Failed sign-in records:</strong> deleted at the next successful sign-in once they are more than a day old.
          </li>
          <li>
            <strong>Content, post records and the change log:</strong> for as long as they are needed to run AhaPuzzle, or until
            they are deleted.
          </li>
        </ul>
        <p>Deleted data can remain in our providers&apos; backups for a limited time before it is overwritten.</p>
      </Section>

      <Section title="Security">
        <p>
          The app uses encrypted connections (HTTPS), a required sign-in for every private page, and limits on failed
          sign-ins. No system is completely secure, so we can&apos;t promise that information will never be accessed without
          permission. To report a security problem, write to <ContactEmail />.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          Depending on where you live, you may have the right to see, correct, delete or receive a copy of your personal
          information, to object to its use or limit it, and to withdraw permission you have given. Write to{" "}
          <ContactEmail /> to use these rights.
        </p>
        <p>
          You can also complain to your data protection authority. In Norway, that is{" "}
          <a href="https://www.datatilsynet.no/en/" className={linkClass}>
            Datatilsynet
          </a>
          .
        </p>
        <p>
          To disconnect Facebook or have Facebook data deleted, follow the{" "}
          <Link href="/data-deletion" className={linkClass}>
            data deletion instructions
          </Link>
          .
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>We will update this page and its date when the way we use information changes.</p>
      </Section>
    </LegalPage>
  );
}
