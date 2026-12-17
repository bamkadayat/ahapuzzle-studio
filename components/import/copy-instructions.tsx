"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button";

export function CopyInstructions({ text }: { text: string }) {
  const [message, setMessage] = useState("");
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonClass("secondary")}
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => setMessage("Copied. Paste it into ChatGPT."),
              () => setMessage("Your browser blocked copying. Open the text below and copy it yourself."),
            )
          }
        >
          <Copy aria-hidden className="size-4" /> Copy instructions
        </button>
        <p role="status" className="text-sm font-medium">
          {message}
        </p>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer rounded-lg py-2 font-semibold text-olive">Show the instructions</summary>
        <pre className="mt-2 max-h-96 overflow-auto rounded-xl border p-3 text-xs wrap-anywhere whitespace-pre-wrap">{text}</pre>
      </details>
    </>
  );
}
