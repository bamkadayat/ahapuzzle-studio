import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { CategoryBadge, StatusBadge } from "@/components/ui/badge";
import { Menu } from "@/components/ui/menu";
import { formatDate } from "@/lib/dates";
import { FORMAT_LABEL, LANGUAGE_LABEL, type ContentSummary } from "@/lib/domain";
import { Thumbnail } from "./thumbnail";

export function ContentTable({ items, timeZone }: { items: ContentSummary[]; timeZone: string }) {
  return (
    // Columns follow the width of the card, not of the screen.
    <div className="@container">
      <table className="w-full text-sm">
        <caption className="sr-only">Content items</caption>
        <thead>
          <tr className="bg-olive/10 text-left">
            <th scope="col" className="rounded-l-lg px-3 py-2.5 font-semibold">
              Content
            </th>
            <th scope="col" className="hidden px-3 py-2.5 font-semibold @2xl:table-cell">
              Category
            </th>
            <th scope="col" className="hidden px-3 py-2.5 font-semibold @2xl:table-cell">
              Status
            </th>
            <th scope="col" className="hidden px-3 py-2.5 font-semibold @md:table-cell">
              Updated
            </th>
            <th scope="col" className="rounded-r-lg px-3 py-2.5">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {items.map((c) => (
            <tr key={c.id}>
              <td className="py-3 pr-3">
                <div className="flex items-center gap-3">
                  <Thumbnail category={c.category} image={c.image} className="h-14 w-21 shrink-0" />
                  <div className="min-w-0">
                    <Link href={`/content/${c.id}`} className="font-semibold wrap-anywhere hover:underline">
                      {c.title}
                    </Link>
                    <p className="mt-0.5 text-xs">
                      {LANGUAGE_LABEL[c.language]} · {FORMAT_LABEL[c.format]}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 @2xl:hidden">
                      <StatusBadge status={c.status} />
                      <CategoryBadge category={c.category} />
                    </div>
                  </div>
                </div>
              </td>
              <td className="hidden px-3 py-3 @2xl:table-cell">
                <CategoryBadge category={c.category} />
              </td>
              <td className="hidden px-3 py-3 @2xl:table-cell">
                <StatusBadge status={c.status} />
              </td>
              <td className="hidden px-3 py-3 whitespace-nowrap @md:table-cell">{formatDate(c.updatedAt, timeZone)}</td>
              <td className="py-3 text-right">
                <div className="inline-block">
                  <Menu
                    label={`Actions for ${c.title}`}
                    trigger={<Ellipsis aria-hidden className="size-5" />}
                    triggerClassName="grid size-11 place-items-center rounded-xl hover:bg-olive/15"
                    items={[
                      { label: "Open", href: `/content/${c.id}` },
                      { label: "Edit", href: `/content/${c.id}/edit` },
                      { label: "Duplicate", href: `/content/new?from=${c.id}` },
                    ]}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
