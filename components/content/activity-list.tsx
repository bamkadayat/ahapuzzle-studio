import Link from "next/link";
import { formatDateTime } from "@/lib/dates";
import type { Activity } from "@/lib/domain";

export function ActivityList({ items, timeZone, showTitle = true }: { items: Activity[]; timeZone: string; showTitle?: boolean }) {
  if (!items.length) return <p className="text-sm">Nothing has happened yet.</p>;
  return (
    <ul className="divide-y">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap justify-between gap-x-4 py-2.5 text-sm">
          <span className="min-w-0 wrap-anywhere">
            {a.action}
            {showTitle && ": "}
            {showTitle &&
              (a.contentId ? (
                <Link href={`/content/${a.contentId}`} className="font-semibold hover:underline">
                  {a.contentTitle}
                </Link>
              ) : (
                <strong className="font-semibold">{a.contentTitle}</strong>
              ))}
          </span>
          <time dateTime={a.createdAt.toISOString()}>{formatDateTime(a.createdAt, timeZone)}</time>
        </li>
      ))}
    </ul>
  );
}
