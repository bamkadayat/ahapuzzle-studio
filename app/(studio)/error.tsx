"use client";

import { TriangleAlert } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div role="alert">
      <EmptyState heading="h1" icon={TriangleAlert} title="This page couldn't load">
        <p>Something went wrong on our side. Your content is safe.</p>
        <button type="button" className={`${buttonClass()} mt-5`} onClick={retry}>
          Try again
        </button>
      </EmptyState>
    </div>
  );
}
