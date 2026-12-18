import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { CategoryBadge, StatusBadge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Menu } from "@/components/ui/menu";
import { formatDate } from "@/lib/dates";
import { FORMAT_LABEL, LANGUAGE_LABEL, type ContentSummary } from "@/lib/domain";
import { DELETABLE, editRule } from "@/lib/workflow";
import { deleteContentAction } from "@/server/content/actions";
import { deleteEverywhereAction } from "@/server/facebook/publish-actions";

const MENU_ITEM = "flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm font-medium hover:bg-olive/15 focus-visible:outline-olive!";

/** The same choices as on the item's own page. The server refuses while it's being sent to Facebook. */
function DeleteItem({ item }: { item: ContentSummary }) {
  const shared = {
    label: "Delete",
    accessibleLabel: `Delete ${item.title}`,
    title: `Delete “${item.title}”?`,
    busyLabel: "Deleting…",
    triggerClassName: MENU_ITEM,
    request: { id: item.id },
  };
  if (item.status === "PUBLISHED")
    return (
      <ConfirmButton {...shared} confirmLabel="Delete from Facebook and Studio" action={deleteEverywhereAction}>
        It&apos;s published, so the post is deleted on Facebook first, with its likes and comments. Then this item is deleted
        here. This can&apos;t be undone. If Facebook doesn&apos;t confirm, nothing is deleted.
      </ConfirmButton>
    );
  if (DELETABLE.includes(item.status))
    return (
      <ConfirmButton {...shared} confirmLabel="Delete content" action={deleteContentAction}>
        This can&apos;t be undone.
      </ConfirmButton>
    );
  // Scheduled: the schedule is cancelled on the item's page first.
  return null;
}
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
                      // Scheduled and published posts can't be edited, as on their own page.
                      ...(editRule(c.status) === "locked" ? [] : [{ label: "Edit", href: `/content/${c.id}/edit` }]),
                      { label: "Duplicate", href: `/content/new?from=${c.id}` },
                    ]}
                  >
                    <DeleteItem item={c} />
                  </Menu>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
