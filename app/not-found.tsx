import { SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PublicShell } from "@/components/shell/public-shell";
import { StudioShell } from "@/components/shell/studio-shell";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getAdmin } from "@/server/auth/session";

export const metadata: Metadata = { title: "Page not found" };

/**
 * For addresses that match no page. Signed in, it shows inside the dashboard;
 * signed out, as a public page that names nothing private.
 */
export default function NotFound() {
  return (
    <Suspense>
      <ForVisitor />
    </Suspense>
  );
}

async function ForVisitor() {
  if (await getAdmin())
    return (
      <StudioShell>
        <EmptyState heading="h1" icon={SearchX} title="We couldn't find that page">
          <p>The address may be wrong, or the page may have moved.</p>
          <Link href="/" className={`${buttonClass()} mt-5`}>
            Go to the dashboard
          </Link>
        </EmptyState>
      </StudioShell>
    );
  return (
    <PublicShell>
      <EmptyState heading="h1" icon={SearchX} title="Page not found">
        <p>The address may be wrong, or the page may have moved.</p>
        <Link href="/privacy" className={`${buttonClass()} mt-5`}>
          Read the privacy policy
        </Link>
      </EmptyState>
    </PublicShell>
  );
}
