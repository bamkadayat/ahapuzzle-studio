import { resized, type ImageRef } from "@/lib/images";

const BOX = { thumb: [336, 224], large: [1200, 1200] } as const;

/** Cloudinary resizes it, so the Next.js optimiser (and Netlify's credits) aren't used. */
export function StoredImage({
  image,
  size,
  alt = "",
  className = "",
}: {
  image: ImageRef;
  size: keyof typeof BOX;
  alt?: string;
  className?: string;
}) {
  const [width, height] = size === "thumb" ? BOX.thumb : [image.width, image.height];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={resized(image.url, size)} alt={alt} width={width} height={height} loading="lazy" decoding="async" className={className} />
  );
}
