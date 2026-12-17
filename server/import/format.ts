import { z } from "zod";
import { LIMITS, MAX_IMPORT_ITEMS, MAX_IMPORT_LENGTH, MAX_SCENE_SECONDS, MAX_SCENES } from "@/lib/content-limits";
import { CATEGORIES, DIFFICULTIES, FORMATS, LANGUAGES, PUZZLE_TYPES } from "@/lib/domain";
import { ContentInput } from "@/server/content/input";

/**
 * Reads what ChatGPT wrote. Everything here is untrusted text. The result has
 * no status, because an import can only become a draft.
 */
export const FORMAT_VERSION = 1;

const text = (max: number) => z.string("Use text.").trim().max(max, `Use ${max} characters or fewer.`);
/** ChatGPT may leave out a field or send null. Both mean empty. */
const optional = (max: number) => text(max).nullish().transform((value) => value ?? "");

/** "Multiple choice" and "multiple-choice" become "MULTIPLE_CHOICE". */
const choice = <const T extends readonly string[]>(values: T, aliases: Record<string, string> = {}) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const name = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
      return aliases[name] ?? name;
    },
    z.enum(values, `Use one of: ${values.map((v) => v.toLowerCase()).join(", ")}.`),
  );

const Scene = z.object({
  narration: optional(LIMITS.narration),
  onScreenText: optional(LIMITS.onScreenText),
  visual: optional(LIMITS.visual),
  seconds: z
    .number("Use a number of seconds.")
    .positive("Use more than 0 seconds.")
    .max(MAX_SCENE_SECONDS, `Use ${MAX_SCENE_SECONDS} seconds or fewer.`)
    .nullish()
    .transform((value) => value ?? null),
});
const Script = z.object({
  hook: optional(LIMITS.hook),
  scenes: z.array(Scene, "Use a list of scenes.").max(MAX_SCENES, `Use ${MAX_SCENES} scenes or fewer.`),
});

const FIELDS = {
  format: z.preprocess((value) => value ?? "POST", choice(FORMATS)),
  language: choice(LANGUAGES, { NB: "NO", NN: "NO", NORWEGIAN: "NO", ENGLISH: "EN" }),
  title: text(LIMITS.title).min(1, "Add a title."),
  category: choice(CATEGORIES),
  type: choice(PUZZLE_TYPES),
  difficulty: choice(DIFFICULTIES),
  question: optional(LIMITS.question),
  options: z
    .array(z.object({ text: z.string("Use text."), correct: z.boolean("Use true or false.").nullish() }), "Use a list of options.")
    .nullish()
    .transform((options) => (options ?? []).map((o) => ({ text: o.text, isCorrect: o.correct ?? false }))),
  answer: optional(LIMITS.answer),
  explanation: optional(LIMITS.explanation),
  caption: optional(LIMITS.caption),
  hashtags: z
    .union([z.string(), z.array(z.string())], "Use a list of hashtags.")
    .nullish()
    .transform((tags) => (Array.isArray(tags) ? tags.join(" ") : (tags ?? ""))),
  script: Script.nullish().transform((script) => script ?? null),
};

const Item = z.object(FIELDS).transform(({ format, language, script, ...fields }, ctx) => {
  // The same checks as the editor, so an import can't hold anything the editor would refuse.
  const content = ContentInput.safeParse({ ...fields, imageId: null });
  if (!content.success) {
    for (const { path, message } of content.error.issues) ctx.addIssue({ code: "custom", path: [...path], message });
    return z.NEVER;
  }
  if (script && format !== "REEL") {
    ctx.addIssue({ code: "custom", path: ["script"], message: "Only a reel can have a script. Change the format to reel." });
    return z.NEVER;
  }
  return { ...content.data, format, language, script };
});
export type ImportItem = z.output<typeof Item>;

/** `problems` are "field: what to fix". An item without `content` can't be saved. */
export type ReadItem = {
  position: number;
  title: string;
  content: ImportItem | null;
  problems: string[];
  /** Fields that were skipped, such as a status. */
  ignored: string[];
  original: string;
};
export type ReadResult = { ok: true; items: ReadItem[] } | { ok: false; error: string };

const Envelope = z.object({ ahapuzzle: z.number(), items: z.array(z.unknown()) });
const refuse = (error: string) => ({ ok: false as const, error });

function parseBlock(input: string): unknown {
  const marker = input.search(/"ahapuzzle"\s*:/);
  const end = input.lastIndexOf("}") + 1;
  // Text around the block can contain brackets too, so the one before the marker is tried first.
  for (const start of [input.lastIndexOf("{", marker), input.indexOf("{")]) {
    const fence = input.indexOf("\n```", marker);
    for (const stop of [fence, end]) {
      if (start < 0 || stop <= start) continue;
      try {
        return JSON.parse(input.slice(start, stop));
      } catch {
        // Try the next one.
      }
    }
  }
  return undefined;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function readItem(raw: unknown, position: number): ReadItem {
  const result = Item.safeParse(raw);
  const title = isObject(raw) && typeof raw.title === "string" ? raw.title.trim().slice(0, LIMITS.title) : "";
  return {
    position,
    title: title || `Item ${position + 1}`,
    content: result.success ? result.data : null,
    problems: result.success ? [] : result.error.issues.map(({ path, message }) => (path.length ? `${path.map((p) => (typeof p === "number" ? p + 1 : String(p))).join(" ")}: ${message}` : "This item isn't in the right format.")),
    ignored: isObject(raw) ? Object.keys(raw).filter((key) => !Object.hasOwn(FIELDS, key)).slice(0, 10).map((key) => key.slice(0, 40)) : [],
    original: JSON.stringify(raw),
  };
}

export function readImport(input: string): ReadResult {
  if (input.length > MAX_IMPORT_LENGTH) return refuse("This text is too long. Import fewer items at a time.");
  const blocks = input.match(/"ahapuzzle"\s*:/g)?.length ?? 0;
  if (!blocks) return refuse("There is no AhaPuzzle block in this text. Ask ChatGPT to use the import format, then copy its whole block.");
  if (blocks > 1) return refuse("There is more than one AhaPuzzle block in this text. Paste one at a time.");
  const block = Envelope.safeParse(parseBlock(input));
  if (!block.success) return refuse("The AhaPuzzle block is incomplete or damaged. Use the copy button on ChatGPT's block, then paste again.");
  const { ahapuzzle: version, items } = block.data;
  if (version !== FORMAT_VERSION) return refuse(`This block uses format ${version}, but Studio reads format ${FORMAT_VERSION}. Give ChatGPT the current instructions.`);
  if (!items.length) return refuse("The block has no items.");
  if (items.length > MAX_IMPORT_ITEMS) return refuse(`The block has ${items.length} items. Import ${MAX_IMPORT_ITEMS} or fewer at a time.`);
  return { ok: true, items: items.map(readItem) };
}
