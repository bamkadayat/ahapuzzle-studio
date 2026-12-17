import { Images } from "lucide-react";
import type { Metadata } from "next";
import { UploadPreview } from "@/components/media/upload-preview";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getTimeZone } from "@/server/data/content";

export const metadata: Metadata = { title: "Images" };

export default async function ImagesPage() {
  // Checks the login. Phase 5 reads the image library here.
  await getTimeZone();
  return (
    <>
      <PageHeader title="Images" description="Reuse any image in new content." />
      <UploadPreview />
      <div className="mt-6">
        <EmptyState icon={Images} title="No images yet">
          <p>You can preview a file above. Saving images comes in the next phase.</p>
        </EmptyState>
      </div>
    </>
  );
}
