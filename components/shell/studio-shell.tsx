import { ChevronDown, CircleUserRound } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Wordmark } from "@/components/shell/logo";
import { MobileNav, NavLinks } from "@/components/shell/nav";
import { Menu } from "@/components/ui/menu";
import { ScheduleCheck } from "@/components/facebook/schedule-check";

/** The signed-in frame: header, sidebar and main area. Used by the studio pages and the not-found page. */
export function StudioShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-cornsilk px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="on-dark sticky top-0 z-20 flex h-18 items-center gap-2 border-b border-cornsilk/20 bg-forest px-3 sm:px-6">
        <Suspense>
          <MobileNav />
        </Suspense>
        <Link href="/" aria-label="AhaPuzzle Studio dashboard" className="rounded-xl">
          <Wordmark />
        </Link>
        <div className="ml-auto">
          <Menu
            label="Admin menu"
            triggerClassName="flex min-h-11 items-center gap-2 rounded-xl px-2 font-semibold text-cornsilk hover:bg-cornsilk/10"
            trigger={
              <>
                <CircleUserRound aria-hidden className="size-7" />
                <span className="hidden sm:inline">Admin</span>
                <ChevronDown aria-hidden className="size-4" />
              </>
            }
            items={[{ label: "Settings", href: "/settings" }]}
          >
            <form action="/logout" method="post">
              <button
                type="submit"
                className="flex min-h-10 w-full items-center rounded-lg px-3 text-sm font-medium hover:bg-olive/15 focus-visible:outline-olive!"
              >
                Log out
              </button>
            </form>
          </Menu>
        </div>
      </header>
      <div className="flex">
        <aside className="on-dark hidden min-h-[calc(100dvh-4.5rem)] w-60 shrink-0 bg-forest lg:block">
          <nav aria-label="Main" className="sticky top-18 max-h-[calc(100dvh-4.5rem)] overflow-y-auto p-4 pt-8">
            <Suspense>
              <NavLinks />
            </Suspense>
          </nav>
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 p-4 outline-none sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <p className="mb-5 rounded-xl bg-clay/25 px-4 py-2 text-sm font-medium">
              Analytics is still a preview. It will be added step by step.
            </p>
            <Suspense>
              <ScheduleCheck />
            </Suspense>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
