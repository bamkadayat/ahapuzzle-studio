import { Images } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Artwork } from "@/components/content/artwork";
import { UploadPreview } from "@/components/media/upload-preview";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SampleAction } from "@/components/ui/sample-action";
import { formatBytes } from "@/lib/format";
import { listMedia } from "@/server/data/content";

export const metadata: Metadata = { title: "Images" };

export default async function ImagesPage({ searchParams }: PageProps<"/images">) {
  const unusedOnly = (await searchParams).show === "unused";
  const all = await listMedia();
  const unused = all.filter((m) => m.usedBy.length === 0);
  const items = unusedOnly ? unused : all;

  return (
    <>
      <PageHeader title="Images" description="Reuse any image in new content." />
      <UploadPreview />

      <nav aria-label="Filter images" className="mt-6 mb-4 flex gap-2">
        {[
          { label: `All (${all.length})`, href: "/images", active: !unusedOnly },
          { label: `Unused (${unused.length})`, href: "/images?show=unused", active: unusedOnly },
        ].map((f) => (
          <Link key={f.href} href={f.href} aria-current={f.active ? "page" : undefined} className={buttonClass(f.active ? "primary" : "secondary")}>
            {f.label}
          </Link>
        ))}
      </nav>

      {items.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {items.map((m) => (
            <li key={m.id} className="flex flex-col rounded-2xl border p-3">
              <Artwork media={m} alt={m.fileName} className="aspect-3/2 w-full" />
              <p className="mt-3 text-sm font-semibold wrap-anywhere">{m.fileName}</p>
              <p className="text-sm">
                {m.width} × {m.height} px, {formatBytes(m.sizeBytes)}
              </p>
              <p className="mt-1 text-sm">
                {m.usedBy.length ? (
                  <>
                    Used in{" "}
                    {m.usedBy.map((u) => (
                      <Link key={u.id} href={`/content/${u.id}`} className="font-semibold text-olive underline">
                        {u.title}
                      </Link>
                    ))}
                  </>
                ) : (
                  "Not used yet"
                )}
              </p>
              <div className="mt-auto flex flex-wrap gap-2 pt-3">
                <SampleAction label="Replace" title={`Replace ${m.fileName}?`} variant="secondary">
                  {m.usedBy.length
                    ? "The new image will appear in all content that uses this one."
                    : "The new image takes the place of this one."}
                </SampleAction>
                {m.usedBy.length === 0 && (
                  <SampleAction label="Delete" confirmLabel="Delete image" title={`Delete ${m.fileName}?`} variant="secondary">
                    This can&apos;t be undone.
                  </SampleAction>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Images} title={unusedOnly ? "No unused images" : "No images yet"} />
      )}
    </>
  );
}
