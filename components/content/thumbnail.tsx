import { Brain, Image as ImageIcon, MessageCircleQuestion, ScanSearch, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/domain";

const STYLE: Record<Category, { icon: LucideIcon; tint: string }> = {
  VISUAL: { icon: ImageIcon, tint: "bg-olive/20" },
  QUIZ: { icon: MessageCircleQuestion, tint: "bg-clay/30" },
  LOGIC: { icon: Brain, tint: "bg-clay/15" },
  OBSERVATION: { icon: ScanSearch, tint: "bg-olive/10" },
};

/** Stands in for the puzzle image until Phase 5 adds real ones. */
export function Thumbnail({ category, className = "" }: { category: Category; className?: string }) {
  const { icon: Icon, tint } = STYLE[category];
  return (
    <span aria-hidden className={`grid place-items-center rounded-lg ${tint} ${className}`}>
      <Icon className="size-6 text-copper" strokeWidth={1.75} />
    </span>
  );
}
