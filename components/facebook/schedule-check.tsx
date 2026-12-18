"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { checkSchedulesAction } from "@/server/facebook/publish-actions";

/** At most once a minute, however often pages change. */
const EVERY = 60_000;
let last = 0;

/**
 * Asks the server whether scheduled posts have gone out, as pages are opened.
 * Facebook does the publishing; this only brings Studio up to date.
 */
export function ScheduleCheck() {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (Date.now() - last < EVERY) return;
    last = Date.now();
    let current = true;
    checkSchedulesAction()
      .then(({ changed }) => current && changed && router.refresh())
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [pathname, router]);
  return null;
}
