import type { Metadata } from "next";
import { ContentEditor } from "@/components/content/content-editor";
import { PageHeader } from "@/components/ui/page-header";
import { getContent, listMedia } from "@/server/data/content";

export const metadata: Metadata = { title: "Create content" };

export default async function NewContentPage({ searchParams }: PageProps<"/content/new">) {
  const { from } = await searchParams;
  const [source, media] = await Promise.all([
    typeof from === "string" ? getContent(from) : undefined,
    listMedia(),
  ]);
  return (
    <>
      <PageHeader
        title={source ? "Duplicate content" : "Create content"}
        description={source ? `Copied from “${source.title}”. The copy starts as a draft.` : "New content starts as a draft."}
      />
      <ContentEditor key={source?.id ?? "new"} source={source} copy media={media} cancelHref={source ? `/content/${source.id}` : "/content"} />
    </>
  );
}
