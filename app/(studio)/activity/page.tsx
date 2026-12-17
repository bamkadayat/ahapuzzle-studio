import type { Metadata } from "next";
import Link from "next/link";
import { ActivityList } from "@/components/content/activity-list";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { pageNumber } from "@/lib/paging";
import { getTimeZone, listActivityPage } from "@/server/data/content";

export const metadata: Metadata = { title: "Activity" };

const hrefFor = (page: number) => `/activity?page=${page}`;

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const page = pageNumber((await searchParams).page);
  const [{ items, total, pages }, timeZone] = await Promise.all([listActivityPage(page), getTimeZone()]);
  return (
    <>
      <PageHeader title="Activity" description={`Every change to your content. Times are in ${timeZone}.`} />
      <Card>
        {items.length === 0 && total > 0 ? (
          <Link href={hrefFor(1)} className={buttonClass()}>
            Go to the first page
          </Link>
        ) : (
          <ActivityList items={items} timeZone={timeZone} />
        )}
        <Pagination page={page} pages={pages} hrefFor={hrefFor} />
      </Card>
    </>
  );
}
