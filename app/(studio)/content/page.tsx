import { Plus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ContentTable } from "@/components/content/content-table";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { inputClass, labelClass } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { CATEGORIES, CATEGORY_LABEL, STATUSES, STATUS_LABEL, oneOf } from "@/lib/domain";
import { MAX_PAGE } from "@/server/content/queries";
import { getTimeZone, listContent } from "@/server/data/content";

export const metadata: Metadata = { title: "Content" };

export default async function ContentPage({ searchParams }: PageProps<"/content">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const category = oneOf(CATEGORIES, params.category);
  const status = oneOf(STATUSES, params.status);
  const requested = Number(params.page);
  const page = Number.isInteger(requested) && requested >= 1 && requested <= MAX_PAGE ? requested : 1;
  const [{ items, total, pages }, timeZone] = await Promise.all([
    listContent({ q, category, status }, page),
    getTimeZone(),
  ]);
  const hrefFor = (n: number) =>
    `/content?${new URLSearchParams({ ...(q && { q }), ...(category && { category }), ...(status && { status }), page: String(n) })}`;
  const filtered = Boolean(q.trim() || category || status);

  return (
    <>
      <PageHeader title="Content" description="Every puzzle and quiz, from idea to published.">
        <Link href="/content/new" className={buttonClass()}>
          <Plus aria-hidden className="size-5" /> Create content
        </Link>
      </PageHeader>

      {/* The key resets the fields when the URL changes, for example after "Clear". */}
      <Form
        key={`${q}|${category}|${status}`}
        action="/content"
        role="search"
        className="mb-5 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <div>
          <label htmlFor="q" className={labelClass}>
            Search
          </label>
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Title, question or hashtag" className={inputClass} />
        </div>
        <div>
          <label htmlFor="category" className={labelClass}>
            Category
          </label>
          <select id="category" name="category" defaultValue={category ?? ""} className={inputClass}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="status" className={labelClass}>
            Status
          </label>
          <select id="status" name="status" defaultValue={status ?? ""} className={inputClass}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className={buttonClass("secondary")}>
            Apply
          </button>
          {filtered && (
            <Link href="/content" className={buttonClass("quiet")}>
              Clear
            </Link>
          )}
        </div>
      </Form>

      <p role="status" className="mb-3 text-sm font-medium">
        {total} {total === 1 ? "item" : "items"}
      </p>
      {items.length ? (
        <Card>
          <ContentTable items={items} timeZone={timeZone} />
          <Pagination page={page} pages={pages} hrefFor={hrefFor} />
        </Card>
      ) : total > 0 ? (
        <EmptyState icon={SearchX} title="There is no such page">
          <Link href={hrefFor(1)} className={`${buttonClass()} mt-4`}>
            Go to the first page
          </Link>
        </EmptyState>
      ) : (
        <EmptyState icon={SearchX} title={filtered ? "Nothing matches these filters" : "No content yet"}>
          <p>{filtered ? "Try a shorter search or clear the filters." : "Create your first puzzle to get started."}</p>
        </EmptyState>
      )}
    </>
  );
}
