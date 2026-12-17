import { Brain, Image as ImageIcon, MessageCircleQuestion, ScanSearch, type LucideIcon } from "lucide-react";
import { StoredImage } from "@/components/media/stored-image";
import type { Category } from "@/lib/domain";
import type { ImageRef } from "@/lib/images";

const STYLE: Record<Category, { icon: LucideIcon; tint: string }> = {
  VISUAL: { icon: ImageIcon, tint: "bg-olive/20" },
  QUIZ: { icon: MessageCircleQuestion, tint: "bg-clay/30" },
  LOGIC: { icon: Brain, tint: "bg-clay/15" },
  OBSERVATION: { icon: ScanSearch, tint: "bg-olive/10" },
};

/** The puzzle image, or an icon for the category when there is none. */
export function Thumbnail({ category, image, className = "" }: { category: Category; image: ImageRef | null; className?: string }) {
  if (image) return <StoredImage image={image} size="thumb" className={`rounded-lg object-cover ${className}`} />;
  const { icon: Icon, tint } = STYLE[category];
  return (
    <span aria-hidden className={`grid place-items-center rounded-lg ${tint} ${className}`}>
      <Icon className="size-6 text-copper" strokeWidth={1.75} />
    </span>
  );
}

/** The whole image, uncropped, for checking it before it is published. */
export function LargeImage({ category, image, title }: { category: Category; image: ImageRef | null; title: string }) {
  if (!image) return <Thumbnail category={category} image={null} className="aspect-3/2 w-full" />;
  // The key keeps the previous image from showing while a new one loads.
  return <StoredImage key={image.id} image={image} size="large" alt={`Image for ${title}`} className="h-auto max-h-128 w-full rounded-lg bg-olive/10 object-contain" />;
}
