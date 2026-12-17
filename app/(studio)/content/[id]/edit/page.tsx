import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentEditor } from "@/components/content/content-editor";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { editRule } from "@/lib/workflow";
import { getContent, listImageChoices } from "@/server/data/content";

export const metadata: Metadata = { title: "Edit content" };

export default async function EditContentPage({ params }: PageProps<"/content/[id]/edit">) {
  const [content, choices] = await Promise.all([getContent((await params).id), listImageChoices()]);
  if (!content) notFound();
  const rule = editRule(content.status);
  const href = `/content/${content.id}`;

  if (rule === "locked") {
    return (
      <EmptyState heading="h1" icon={Lock} title={content.status === "SCHEDULED" ? "This post is scheduled" : "This post is published"}>
        <p>
          {content.status === "SCHEDULED"
            ? "Cancel the schedule before you edit it."
            : "Published posts can't be edited. Duplicate it to make a new version."}
        </p>
        <Link href={href} className={`${buttonClass()} mt-5`}>
          Back to the post
        </Link>
      </EmptyState>
    );
  }
  return (
    <>
      <PageHeader title="Edit content" description={content.title} />
      {rule === "returns-to-draft" && (
        <p className="mb-5 rounded-xl border border-copper p-4 text-sm font-medium">
          This content is approved. Saving returns it to Draft, and it will need approval again.
        </p>
      )}
      <ContentEditor key={content.updatedAt.getTime()} source={content} choices={choices} cancelHref={href} />
    </>
  );
}
