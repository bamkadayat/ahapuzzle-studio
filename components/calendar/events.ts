import { dayKey } from "@/lib/dates";
import type { CalendarEvent } from "@/lib/domain";

export function eventsByDay(events: CalendarEvent[], timeZone: string): Map<string, CalendarEvent[]> {
  return Map.groupBy(events, (e) => dayKey(e.at, timeZone));
}
