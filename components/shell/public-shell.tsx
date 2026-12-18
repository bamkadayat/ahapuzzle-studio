import type { ReactNode } from "react";
import Link from "next/link";
import { linkClass } from "@/components/legal/legal-page";
import { Wordmark } from "@/components/shell/logo";
import { LEGAL_PAGES, OPERATOR } from "@/lib/legal";

/** The frame of the public pages. Nothing inside may read private data. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="on-dark flex h-18 items-center bg-forest px-4 sm:px-6">
        <Wordmark />
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">{children}</main>
      <footer className="border-t py-6 text-sm">
        <div className="mx-auto flex max-w-3xl flex-wrap px-4 sm:px-6 items-center justify-between gap-x-6 gap-y-2">
          <p>{OPERATOR}</p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-5">
            {LEGAL_PAGES.map(({ href, label }) => (
              <Link key={href} href={href} className={`${linkClass} inline-flex min-h-11 items-center`}>
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
