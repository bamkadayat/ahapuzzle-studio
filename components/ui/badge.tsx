import { CalendarClock, CircleCheck, Eye, FilePen, Lightbulb, Send, type LucideIcon } from "lucide-react";
import { CATEGORY_LABEL, STATUS_LABEL, type Category, type Status } from "@/lib/domain";

const STATUS_STYLE: Record<Status, { icon: LucideIcon; className: string }> = {
  IDEA: { icon: Lightbulb, className: "border-forest/25" },
  DRAFT: { icon: FilePen, className: "border-transparent bg-clay/25" },
  READY_FOR_REVIEW: { icon: Eye, className: "border-transparent bg-clay/60" },
  APPROVED: { icon: CircleCheck, className: "border-transparent bg-olive/30" },
  SCHEDULED: { icon: CalendarClock, className: "border-olive/60 bg-olive/10" },
  PUBLISHED: { icon: Send, className: "border-transparent bg-olive text-cornsilk" },
};

const PILL =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold";

export function StatusBadge({ status }: { status: Status }) {
  const { icon: Icon, className } = STATUS_STYLE[status];
  return (
    <span className={`${PILL} ${className}`}>
      <Icon aria-hidden className="size-3.5" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function CategoryBadge({ category }: { category: Category }) {
  return <span className={`${PILL} border-transparent bg-olive/15`}>{CATEGORY_LABEL[category]}</span>;
}
