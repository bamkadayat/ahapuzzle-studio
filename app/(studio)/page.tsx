import {
  ArrowRight,
  CalendarDays,
  ChartColumn,
  CircleCheck,
  CirclePlus,
  Eye,
  File,
  ImageUp,
  Layers,
  Send,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MiniCalendar } from "@/components/calendar/mini-calendar";
import { ContentTable } from "@/components/content/content-table";
import { CategoryDonut } from "@/components/dashboard/category-donut";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { dayKey, formatDateTime, parseMonth } from "@/lib/dates";
import { CATEGORIES, STATUSES, type Category, type Status } from "@/lib/domain";
import {
  countContent,
  getNow,
  getTimeZone,
  listActivity,
  listEvents,
  listRecent,
  listUpcoming,
} from "@/server/data/content";

export const metadata: Metadata = { title: "Dashboard" };

const TEXT_LINK = "inline-flex min-h-8 items-center gap-1 rounded-lg text-sm font-semibold text-olive hover:underline";

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const [params, now, timeZone] = await Promise.all([searchParams, getNow(), getTimeZone()]);
  const today = dayKey(now, timeZone);
  const month = parseMonth(params.month) ?? today.slice(0, 7);
  const [counts, recent, activity, upcoming, events] = await Promise.all([
    countContent(),
    listRecent(5),
    listActivity(5),
    listUpcoming(5),
    listEvents(month, timeZone),
  ]);

  const count = (s: Status) => counts.byStatus[s] ?? 0;
  const total = STATUSES.reduce((sum, s) => sum + count(s), 0);
  const ideas = count("IDEA");
  const stats = [
    { label: "Total content", value: total, icon: Layers, href: "/content", tint: "bg-olive/20" },
    {
      label: "Drafts",
      value: count("DRAFT"),
      note: ideas ? `+ ${ideas} ${ideas === 1 ? "idea" : "ideas"}` : undefined,
      icon: File,
      href: "/content?status=DRAFT",
      tint: "bg-clay/15",
    },
    { label: "Needs review", value: count("READY_FOR_REVIEW"), icon: Eye, href: "/approvals", tint: "bg-clay/25" },
    { label: "Approved", value: count("APPROVED"), icon: CircleCheck, href: "/content?status=APPROVED", tint: "bg-olive/20" },
    { label: "Scheduled", value: count("SCHEDULED"), icon: CalendarDays, href: "/calendar", tint: "bg-clay/15" },
    { label: "Published", value: count("PUBLISHED"), icon: Send, href: "/content?status=PUBLISHED", tint: "bg-clay/35" },
  ];
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, counts.byCategory[c] ?? 0])) as Record<Category, number>;

  return (
    <>
      <PageHeader title="Dashboard" description="Your content at a glance." />

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 min-[87.5rem]:grid-cols-6">
        {stats.map(({ label, value, note, icon: Icon, href, tint }) => (
          <li key={label}>
            <Link href={href} className={`flex h-full items-start gap-3 rounded-2xl border p-4 hover:border-olive ${tint}`}>
              <Icon aria-hidden className="mt-1 size-8 shrink-0 text-copper" strokeWidth={1.75} />
              <span>
                <span className="block text-3xl leading-tight font-extrabold">{value}</span>
                <span className="block text-sm font-medium">{label}</span>
                {note && <span className="block text-xs">{note}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]">
        <Card
          title="Recent content"
          action={
            <Link href="/content" className={TEXT_LINK}>
              View all <ArrowRight aria-hidden className="size-4" />
            </Link>
          }
        >
          {recent.length ? (
            <ContentTable items={recent} timeZone={timeZone} />
          ) : (
            <p className="text-sm">
              Nothing here yet.{" "}
              <Link href="/content/new" className="font-semibold text-olive underline">
                Create your first puzzle
              </Link>
            </p>
          )}
        </Card>
        <Card title="Publishing calendar">
          <MiniCalendar
            month={month}
            today={today}
            events={events}
            timeZone={timeZone}
            hrefFor={(m) => `/?month=${m}`}
          />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Quick actions">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Create content", href: "/content/new", icon: CirclePlus, style: "bg-olive text-cornsilk hover:bg-forest" },
              { label: "Upload image", href: "/images", icon: ImageUp, style: "bg-clay/35 hover:bg-clay/50" },
              { label: "Schedule post", href: "/content?status=APPROVED", icon: CalendarDays, style: "bg-olive/20 hover:bg-olive/30" },
              { label: "View analytics", href: "/analytics", icon: ChartColumn, style: "bg-clay/20 hover:bg-clay/35" },
            ].map(({ label, href, icon: Icon, style }) => (
              <li key={label}>
                <Link
                  href={href}
                  className={`flex h-full min-h-28 flex-col items-center justify-center gap-3 rounded-2xl p-3 text-center text-sm font-semibold transition-colors ${style}`}
                >
                  <Icon aria-hidden className="size-8" strokeWidth={1.75} />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Content by category">
          <CategoryDonut counts={byCategory} />
        </Card>
        <Card title="Upcoming posts">
          {upcoming.length ? (
            <ul className="divide-y">
              {upcoming.map(({ id, contentId, title, at }) => (
                <li key={id} className="flex flex-wrap justify-between gap-x-4 py-2.5 text-sm">
                  <Link href={`/content/${contentId}`} className="font-semibold hover:underline">
                    {title}
                  </Link>
                  <span>
                    {formatDateTime(at, timeZone)} {timeZone}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Nothing is scheduled.</p>
          )}
        </Card>
        <Card title="Recent activity">
          {activity.length === 0 && <p className="text-sm">Nothing has happened yet.</p>}
          <ul className="divide-y">
            {activity.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-x-4 py-2.5 text-sm">
                <span>
                  {a.action}:{" "}
                  {a.contentId ? (
                    <Link href={`/content/${a.contentId}`} className="font-semibold hover:underline">
                      {a.contentTitle}
                    </Link>
                  ) : (
                    <strong className="font-semibold">{a.contentTitle}</strong>
                  )}
                </span>
                <span>{formatDateTime(a.createdAt, timeZone)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
