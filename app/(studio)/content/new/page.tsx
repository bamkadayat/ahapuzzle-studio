import type { Metadata } from "next";
import { ContentEditor } from "@/components/content/content-editor";
import { PageHeader } from "@/components/ui/page-header";
import { getContent } from "@/server/data/content";

export const metadata: Metadata = { title: "Create content" };

export default async function NewContentPage({ searchParams }: PageProps<"/content/new">) {
  const { from } = await searchParams;
  const source = typeof from === "string" ? ((await getContent(from)) ?? undefined) : undefined;
  return (
    <>
      <PageHeader
        title={source ? "Duplicate content" : "Create content"}
        description={source ? `Copied from “${source.title}”. The copy starts as a draft.` : "Only the title is needed to save. You can finish the rest later."}
      />
      <ContentEditor key={source ? `${source.id} ${source.updatedAt.getTime()}` : "new"} source={source} copy cancelHref={source ? `/content/${source.id}` : "/content"} />
    </>
  );
}
