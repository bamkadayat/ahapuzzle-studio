import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-forest/25 px-6 py-14 text-center">
      <Icon aria-hidden className="size-9 text-copper" />
      <h2 className="mt-3 text-lg font-bold">{title}</h2>
      {children && <div className="mt-1 max-w-md text-forest/80">{children}</div>}
    </div>
  );
}
