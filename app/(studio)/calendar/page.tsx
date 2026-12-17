import { CalendarX, ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { eventsByDay, toEvents } from "@/components/calendar/events";
import { StatusActions } from "@/components/content/status-actions";
import { StatusBadge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { dayKey, dayLabel, formatTime, monthLabel, monthWeeks, parseMonth, shiftMonth } from "@/lib/dates";
import { getNow, getTimeZone, listContent } from "@/server/data/content";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const [params, items, now, timeZone] = await Promise.all([searchParams, listContent(), getNow(), getTimeZone()]);
  const today = dayKey(now, timeZone);
  const month = parseMonth(params.month) ?? today.slice(0, 7);
  const byDay = eventsByDay(toEvents(items), timeZone);
  const agenda = [...byDay].filter(([day]) => day.startsWith(month));

  return (
    <>
      <PageHeader title="Calendar" description={`All times are in ${timeZone}.`}>
        <Link href={`/calendar?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className={buttonClass("secondary")}>
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <p aria-live="polite" className="w-40 text-center text-lg font-bold">
          {monthLabel(month)}
        </p>
        <Link href={`/calendar?month=${shiftMonth(month, 1)}`} aria-label="Next month" className={buttonClass("secondary")}>
          <ChevronRight aria-hidden className="size-5" />
        </Link>
        <Link href="/calendar" className={buttonClass("secondary")}>
          Today
        </Link>
      </PageHeader>

      <div className="hidden overflow-hidden rounded-2xl border md:block">
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">{monthLabel(month)}</caption>
          <thead className="bg-olive/10">
            <tr>
              {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d) => (
                <th key={d} scope="col" className="py-2.5 font-semibold">
                  <abbr title={d} className="no-underline">
                    {d.slice(0, 3)}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthWeeks(month).map((week, i) => (
              <tr key={i} className="border-t">
                {week.map((day, j) => (
                  <td
                    key={j}
                    aria-current={day === today ? "date" : undefined}
                    className={`h-28 border-l p-1.5 align-top first:border-l-0 ${day ? "" : "bg-olive/5"}`}
                  >
                    {day && (
                      <span className={`grid size-7 place-items-center rounded-full font-semibold ${day === today ? "bg-forest text-cornsilk" : ""}`}>
                        {Number(day.slice(8))}
                      </span>
                    )}
                    <ul className="mt-1 space-y-1">
                      {(day ? (byDay.get(day) ?? []) : []).map(({ content, at, kind }) => (
                        <li key={content.id}>
                          <Link
                            href={`/content/${content.id}`}
                            className={`block rounded-lg border-l-4 px-2 py-1 text-xs hover:underline ${
                              kind === "scheduled" ? "border-olive bg-olive/20" : "border-copper bg-clay/25"
                            }`}
                          >
                            <span className="sr-only">{kind === "scheduled" ? "Scheduled" : "Published"} </span>
                            <span className="block font-medium">{formatTime(at, timeZone)}</span>
                            <span className="line-clamp-2 font-semibold wrap-anywhere">{content.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-2 mb-4 text-xl font-bold md:mt-8">Posts in {monthLabel(month)}</h2>
      {agenda.length ? (
        <ol className="grid gap-5">
          {agenda.map(([day, events]) => (
            <li key={day} id={`day-${day}`} className="scroll-mt-24">
              <h3 className="mb-2 text-sm font-semibold">{dayLabel(day)}</h3>
              <ul className="grid gap-2">
                {events.map(({ content, at }) => (
                  <li key={content.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 text-sm">
                        {formatTime(at, timeZone)} <StatusBadge status={content.status} />
                      </p>
                      <Link href={`/content/${content.id}`} className="mt-1 block font-semibold hover:underline">
                        {content.title}
                      </Link>
                    </div>
                    {content.status === "SCHEDULED" && (
                      <div className="flex flex-wrap gap-2">
                        <StatusActions content={content} timeZone={timeZone} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState icon={CalendarX} title="No posts this month">
          <Link href="/content?status=APPROVED" className={`${buttonClass()} mt-4`}>
            See approved content
          </Link>
        </EmptyState>
      )}
    </>
  );
}
