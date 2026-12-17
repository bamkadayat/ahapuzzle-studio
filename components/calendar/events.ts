import { dayKey } from "@/lib/dates";
import type { Content } from "@/lib/domain";

export type CalendarEvent = { content: Content; at: Date; kind: "scheduled" | "published" };

export function toEvents(items: Content[]): CalendarEvent[] {
  return items
    .flatMap((content): CalendarEvent[] => {
      if (content.status === "PUBLISHED" && content.publishedAt)
        return [{ content, at: content.publishedAt, kind: "published" }];
      if (content.status === "SCHEDULED" && content.scheduledAt)
        return [{ content, at: content.scheduledAt, kind: "scheduled" }];
      return [];
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

export function eventsByDay(events: CalendarEvent[], timeZone: string): Map<string, CalendarEvent[]> {
  return Map.groupBy(events, (e) => dayKey(e.at, timeZone));
}
