import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { dayLabel, monthLabel, monthWeeks, shiftMonth } from "@/lib/dates";
import { eventsByDay, type CalendarEvent } from "./events";

const NAV = "grid size-11 place-items-center rounded-xl hover:bg-olive/15";
const DOT = { scheduled: "bg-olive", published: "bg-copper" } as const;

export function MiniCalendar({
  month,
  today,
  events,
  timeZone,
  hrefFor,
}: {
  month: string;
  today: string;
  events: CalendarEvent[];
  timeZone: string;
  hrefFor: (month: string) => string;
}) {
  const byDay = eventsByDay(events, timeZone);
  const inMonth = [...byDay].filter(([day]) => day.startsWith(month)).flatMap(([, list]) => list);
  const count = (kind: CalendarEvent["kind"]) => inMonth.filter((e) => e.kind === kind).length;

  return (
    <div>
      <div className="mb-2 flex items-center justify-center gap-2">
        <Link href={hrefFor(shiftMonth(month, -1))} scroll={false} aria-label="Previous month" className={NAV}>
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <p className="w-32 text-center font-bold">{monthLabel(month, "short")}</p>
        <Link href={hrefFor(shiftMonth(month, 1))} scroll={false} aria-label="Next month" className={NAV}>
          <ChevronRight aria-hidden className="size-5" />
        </Link>
      </div>
      <table className="w-full table-fixed text-center text-sm">
        <caption className="sr-only">{monthLabel(month)}</caption>
        <thead>
          <tr>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <th key={d} scope="col" className="pb-2 text-xs font-semibold">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(month).map((week, i) => (
            <tr key={i}>
              {week.map((day, j) => {
                const list = day ? (byDay.get(day) ?? []) : [];
                const isToday = day === today;
                const face = `mx-auto grid size-8 place-items-center rounded-full ${
                  isToday ? "bg-forest font-bold text-cornsilk" : list.length ? "bg-olive/20 font-semibold" : ""
                }`;
                return (
                  <td key={j} className="h-11 align-top" aria-current={isToday ? "date" : undefined}>
                    {day && list.length > 0 ? (
                      <Link
                        href={`/calendar?month=${month}#day-${day}`}
                        aria-label={`${dayLabel(day)}: ${list.length} ${list.length === 1 ? "post" : "posts"}`}
                        className="block rounded-lg"
                      >
                        <span className={face}>{Number(day.slice(8))}</span>
                        <span className="mt-0.5 flex h-1.5 justify-center gap-0.5">
                          {list.slice(0, 3).map((e) => (
                            <span key={e.content.id} className={`size-1.5 rounded-full ${DOT[e.kind]}`} />
                          ))}
                        </span>
                      </Link>
                    ) : (
                      day && <span className={face}>{Number(day.slice(8))}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-full bg-olive" />
          Scheduled ({count("scheduled")})
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-full bg-copper" />
          Published ({count("published")})
        </li>
      </ul>
    </div>
  );
}
