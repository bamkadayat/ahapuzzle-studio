import { createHash } from "node:crypto";

/** Lower case, with everything except letters, numbers and symbols (like + or an emoji) read as a space. */
function simplify(text: string): string {
  const simple = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\uFE0F/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\p{S}]+/gu, " ")
    .trim();
  return simple || text.trim();
}

/**
 * The same for puzzles that differ only in capitals, spaces or punctuation.
 * A puzzle without a question, such as an image, is known by its title.
 */
export function fingerprint({ title, question, answer }: { title: string; question: string; answer: string }): string {
  return createHash("sha256").update(JSON.stringify([simplify(question || title), simplify(answer)])).digest("hex");
}
