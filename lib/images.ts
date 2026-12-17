export const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;
export type ImageFormat = keyof typeof IMAGE_TYPES;

/** Cloudinary's limits on the free plan. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 25_000_000;

/** What a page needs to show an image. */
export type ImageRef = { id: string; url: string; fileName: string; width: number; height: number };

const SIZE = {
  thumb: "c_fill,w_336,h_224",
  large: "c_limit,w_1200,h_1200",
} as const;

/** The same image, resized by Cloudinary and sent in the best format for the browser. */
export function resized(url: string, size: keyof typeof SIZE): string {
  return url.replace("/image/upload/", `/image/upload/${SIZE[size]},f_auto,q_auto/`);
}
