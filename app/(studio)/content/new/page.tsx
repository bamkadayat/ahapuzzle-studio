import type { Metadata } from "next";
import { ContentEditor } from "@/components/content/content-editor";
import { PageHeader } from "@/components/ui/page-header";
import { getContent, getImage, listImageChoices } from "@/server/data/content";

export const metadata: Metadata = { title: "Create content" };

export default async function NewContentPage({ searchParams }: PageProps<"/content/new">) {
  const { from, image: imageId } = await searchParams;
  const source = typeof from === "string" ? ((await getContent(from)) ?? undefined) : undefined;
  const [choices, image] = await Promise.all([
    listImageChoices(),
    !source && typeof imageId === "string" ? getImage(imageId) : null,
  ]);
  return (
    <>
      <PageHeader
        title={source ? "Duplicate content" : "Create content"}
        description={source ? `Copied from “${source.title}”. The copy starts as a draft.` : "Only the title is needed to save. You can finish the rest later."}
      />
      <ContentEditor key={source ? `${source.id} ${source.updatedAt.getTime()}` : `new ${image?.id ?? ""}`} source={source} copy image={image} choices={choices} cancelHref={source ? `/content/${source.id}` : "/content"} />
    </>
  );
}
