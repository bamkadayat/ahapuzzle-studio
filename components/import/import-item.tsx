import { CopyCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { ScriptView } from "@/components/content/script-view";
import { CategoryBadge } from "@/components/ui/badge";
import { DIFFICULTY_LABEL, FORMAT_LABEL, LANGUAGE_LABEL, PUZZLE_TYPE_LABEL, STATUS_LABEL } from "@/lib/domain";
import type { PreviewItem } from "@/server/import/service";

function DuplicateNote({ duplicate }: { duplicate: NonNullable<PreviewItem["duplicate"]> }) {
  return (
    <p className="mt-3 flex gap-2 rounded-xl bg-clay/25 p-3 text-sm font-medium">
      <CopyCheck aria-hidden className="size-5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        {duplicate.where === "studio" && (
          <>
            Already in Studio as{" "}
            <Link href={`/content/${duplicate.contentId}`} className="font-semibold underline">
              {duplicate.title}
            </Link>{" "}
            ({STATUS_LABEL[duplicate.status]}). Importing it adds a second draft and leaves that one as it is.
          </>
        )}
        {duplicate.where === "deleted" && "You imported this puzzle before and deleted it."}
        {duplicate.where === "paste" && `The same puzzle as item ${duplicate.position + 1} in this list.`}
      </span>
    </p>
  );
}

export function ImportItem({
  item: { position, title, content, problems, ignored, duplicate },
  checked,
  disabled,
  onChange,
}: {
  item: PreviewItem;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <li className={`rounded-2xl border p-5 ${content ? "" : "border-copper"}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="min-w-0 text-lg font-bold wrap-anywhere">
          {position + 1}. {title}
        </h3>
        {content && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={(e) => onChange(e.target.checked)}
              aria-label={`${duplicate ? "Import anyway" : "Import"}: ${title}`}
              className="size-5 accent-olive"
            />
            {duplicate ? "Import anyway" : "Import"}
          </label>
        )}
      </div>

      {problems.length > 0 && (
        <div className="mt-2 text-sm">
          <p className="flex gap-2 font-semibold">
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-copper" /> Ask ChatGPT to fix this, then paste the new block:
          </p>
          <ul className="mt-1 list-disc pl-12">
            {problems.map((problem) => (
              <li key={problem} className="wrap-anywhere">
                {problem}
              </li>
            ))}
          </ul>
        </div>
      )}
      {duplicate && <DuplicateNote duplicate={duplicate} />}

      {content && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <CategoryBadge category={content.category} />
            <span>
              {PUZZLE_TYPE_LABEL[content.type]} · {DIFFICULTY_LABEL[content.difficulty]} · {LANGUAGE_LABEL[content.language]} ·{" "}
              {FORMAT_LABEL[content.format]}
            </span>
          </div>
          <dl className="mt-3 grid gap-3 text-sm wrap-anywhere whitespace-pre-line">
            <div>
              <dt className="font-semibold">Question</dt>
              <dd>{content.question || "None, so it must be in the image"}</dd>
              {content.options.map((o, i) => (
                <dd key={i} className={`mt-1 ${o.isCorrect ? "font-semibold" : ""}`}>
                  {String.fromCharCode(65 + i)}. {o.text}
                  {o.isCorrect && " (correct)"}
                </dd>
              ))}
            </div>
            <div>
              <dt className="font-semibold">Answer</dt>
              <dd>{content.answer || "Not written yet"}</dd>
            </div>
            {content.explanation && (
              <div>
                <dt className="font-semibold">Explanation</dt>
                <dd>{content.explanation}</dd>
              </div>
            )}
            <div>
              <dt className="font-semibold">Caption</dt>
              <dd>{content.caption || "Not written yet"}</dd>
              <dd className="mt-1 font-semibold text-olive">{content.hashtags}</dd>
            </div>
            {content.script && (
              <div>
                <dt className="mb-1 font-semibold">Script</dt>
                <dd>
                  <ScriptView script={content.script} />
                </dd>
              </div>
            )}
          </dl>
        </>
      )}
      {ignored.length > 0 && (
        <p className="mt-3 text-sm wrap-anywhere">Skipped, because Studio decides this or doesn&apos;t use it: {ignored.join(", ")}.</p>
      )}
    </li>
  );
}
