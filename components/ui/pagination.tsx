import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "./button";

export function Pagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-5 flex flex-wrap items-center justify-center gap-3">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className={buttonClass("secondary")}>
          <ChevronLeft aria-hidden className="size-4" /> Previous
        </Link>
      )}
      <p className="text-sm font-medium">
        Page {page} of {pages}
      </p>
      {page < pages && (
        <Link href={hrefFor(page + 1)} className={buttonClass("secondary")}>
          Next <ChevronRight aria-hidden className="size-4" />
        </Link>
      )}
    </nav>
  );
}
