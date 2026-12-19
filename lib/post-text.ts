import type { Content } from "./domain";

/**
 * The text Facebook shows. Without an image the question and options must be
 * in the text, because nothing else shows them.
 */
export function postText(c: Pick<Content, "question" | "options" | "caption" | "hashtags" | "image">): string {
  const puzzle = c.image ? [] : [c.question, c.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o.text}`).join("\n")];
  return [...puzzle, c.caption, c.hashtags]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
}

/** "puzzle, #quiz" becomes "#puzzle #quiz", without repeats. Also used for the preview while typing. */
export function tidyHashtags(input: string): string {
  const tags = input.split(/[\s,]+/).filter(Boolean).map((tag) => `#${tag.replace(/^#+/, "")}`);
  return tags.filter((tag, i) => tags.findIndex((t) => t.toLowerCase() === tag.toLowerCase()) === i).join(" ");
}

/** A Reel's description: the video shows the puzzle, so only the caption and hashtags. */
export function reelText(c: Pick<Content, "caption" | "hashtags">): string {
  return [c.caption, c.hashtags]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
}

/** Facebook doesn't list WebP as accepted, so Cloudinary sends those as JPEG. */
export function publishableImage(url: string): string {
  return url.replace(/\.webp$/i, ".jpg");
}

export const PUBLISH_ERRORS: Record<number, string> = {
  190: "Facebook no longer accepts the connection. Connect again in Settings.",
  200: "The app isn't allowed to post on this Page. Connect again and allow every permission.",
  10: "The app isn't allowed to post on this Page. Connect again and allow every permission.",
  368: "Facebook blocked this post as unwanted or against its rules. Check the text and image.",
  324: "Facebook couldn't read the image. Choose another image, or try again later.",
  506: "Facebook says this is a duplicate of a recent post.",
};

export function publishError(code: number | null): string {
  return (code !== null && PUBLISH_ERRORS[code]) || `Facebook refused the post${code === null ? "" : ` (error ${code})`}. Nothing was published.`;
}
