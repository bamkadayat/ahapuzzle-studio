import { SearchX } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <EmptyState heading="h1" icon={SearchX} title="We couldn't find that item">
      <p>It may have been deleted, or the link may be wrong.</p>
      <Link href="/content" className={`${buttonClass()} mt-5`}>
        Go to content
      </Link>
    </EmptyState>
  );
}
