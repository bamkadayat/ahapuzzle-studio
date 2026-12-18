"use client";

import {
  ChartColumn,
  CalendarDays,
  House,
  Images,
  Menu as MenuIcon,
  Puzzle,
  Settings,
  SquareCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";

const ITEMS = [
  { href: "/", label: "Dashboard", icon: House },
  { href: "/content", label: "Content", icon: Puzzle },
  { href: "/approvals", label: "Approvals", icon: SquareCheck },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/analytics", label: "Analytics", icon: ChartColumn },
  { href: "/images", label: "Images", icon: Images },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-12 items-center gap-4 rounded-xl px-4 font-semibold text-cornsilk transition-colors ${
                active ? "bg-olive" : "hover:bg-cornsilk/10"
              }`}
            >
              <Icon aria-hidden className="size-5.5" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function MobileNav() {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Open menu"
        onClick={() => ref.current?.showModal()}
        className="grid size-11 place-items-center rounded-xl text-cornsilk hover:bg-cornsilk/10"
      >
        <MenuIcon aria-hidden />
      </button>
      <dialog
        ref={ref}
        aria-label="Main menu"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="on-dark m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-forest backdrop:bg-forest/60"
      >
        <div className="min-h-full p-4">
          <button
            type="button"
            aria-label="Close menu"
            onClick={close}
            className="mb-4 ml-auto grid size-11 place-items-center rounded-xl text-cornsilk hover:bg-cornsilk/10"
          >
            <X aria-hidden />
          </button>
          <nav aria-label="Main">
            <NavLinks onNavigate={close} />
          </nav>
        </div>
      </dialog>
    </div>
  );
}
