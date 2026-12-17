import type { Metadata } from "next";
import { CopyInstructions } from "@/components/import/copy-instructions";
import { ImportForm } from "@/components/import/import-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { IMPORT_INSTRUCTIONS } from "@/lib/import-instructions";
import { requireAdmin } from "@/server/auth/session";

export const metadata: Metadata = { title: "Import from ChatGPT" };

export default async function ImportPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Import from ChatGPT" description="Everything starts as a draft. Nothing is approved or published." />
      <div className="grid max-w-4xl gap-5">
        <Card title="Give ChatGPT the format">
          <p className="mb-4 text-sm">
            Do this once for each ChatGPT chat or project. ChatGPT then ends its answer with a block that Studio can read.
          </p>
          <CopyInstructions text={IMPORT_INSTRUCTIONS} />
        </Card>
        <ImportForm />
      </div>
    </>
  );
}
