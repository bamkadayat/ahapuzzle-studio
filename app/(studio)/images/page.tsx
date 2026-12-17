import { Images } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ImageUpload } from "@/components/media/image-upload";
import { StoredImage } from "@/components/media/stored-image";
import { buttonClass } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { formatDate } from "@/lib/dates";
import { formatBytes } from "@/lib/format";
import { pageNumber } from "@/lib/paging";
import { getTimeZone, listImages } from "@/server/data/content";
import { deleteImageAction } from "@/server/media/actions";

export const metadata: Metadata = { title: "Images" };

const hrefFor = (page: number) => `/images?page=${page}`;

export default async function ImagesPage({ searchParams }: PageProps<"/images">) {
  const page = pageNumber((await searchParams).page);
  const [{ items, total, pages }, timeZone] = await Promise.all([listImages(page), getTimeZone()]);
  return (
    <>
      <PageHeader title="Images" description="Reuse any image in new content." />
      <ImageUpload />
      <p className="mt-6 mb-3 text-sm font-medium">
        {total} {total === 1 ? "image" : "images"}
      </p>
      {items.length > 0 ? (
        <>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((image) => (
              <li key={image.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border">
                <a href={image.url} target="_blank" rel="noreferrer" aria-label={`Open ${image.fileName} in full size`}>
                  <StoredImage image={image} size="thumb" className="aspect-3/2 w-full bg-olive/10 object-cover" />
                </a>
                <div className="flex flex-1 flex-col gap-1 p-4 text-sm">
                  <h2 className="font-semibold wrap-anywhere">{image.fileName}</h2>
                  <p>
                    {image.width} × {image.height} px, {formatBytes(image.sizeBytes)}
                  </p>
                  <p>Added {formatDate(image.createdAt, timeZone)}</p>
                  <p className="wrap-anywhere">
                    {image.usedIn.length === 0 && "Not used yet"}
                    {image.usedIn.length > 0 && "Used in "}
                    {image.usedIn.slice(0, 3).map((c, i) => (
                      <span key={c.id}>
                        {i > 0 && ", "}
                        <Link href={`/content/${c.id}`} className="font-semibold text-olive underline">
                          {c.title}
                        </Link>
                      </span>
                    ))}
                    {image.usedIn.length > 3 && ` and ${image.usedIn.length - 3} more`}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Link href={`/content/new?image=${image.id}`} className={buttonClass("secondary")}>
                      Use in new content
                    </Link>
                    {image.usedIn.length === 0 && (
                      <ConfirmButton
                        label="Delete"
                        accessibleLabel={`Delete ${image.fileName}`}
                        title={`Delete “${image.fileName}”?`}
                        confirmLabel="Delete image"
                        busyLabel="Deleting…"
                        variant="secondary"
                        action={deleteImageAction}
                        request={{ id: image.id }}
                      >
                        This can&apos;t be undone.
                      </ConfirmButton>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} pages={pages} hrefFor={hrefFor} />
        </>
      ) : (
        <EmptyState icon={Images} title={total > 0 ? "There is no such page" : "No images yet"}>
          {total > 0 ? (
            <Link href={hrefFor(1)} className={`${buttonClass()} mt-4`}>
              Go to the first page
            </Link>
          ) : (
            <p>Upload your first image above.</p>
          )}
        </EmptyState>
      )}
    </>
  );
}
