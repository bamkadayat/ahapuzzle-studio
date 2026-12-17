import { z } from "zod";
import { LIMITS, MAX_OPTIONS } from "@/lib/content-limits";
import { APPROVAL_STEPS } from "@/lib/workflow";
import { CATEGORIES, DIFFICULTIES, PUZZLE_TYPES } from "@/lib/domain";

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);

/** "puzzle, #quiz" becomes "#puzzle #quiz", without repeats. */
function tidyHashtags(input: string): string {
  const tags = input.split(/[\s,]+/).filter(Boolean).map((tag) => `#${tag.replace(/^#+/, "")}`);
  return tags.filter((tag, i) => tags.findIndex((t) => t.toLowerCase() === tag.toLowerCase()) === i).join(" ");
}

const Hashtags = z
  .string()
  // Before tidying, so a huge input is turned away cheaply.
  .max(LIMITS.hashtags, `Use ${LIMITS.hashtags} characters or fewer.`)
  .transform(tidyHashtags)
  .pipe(
    z
      .string()
      .max(LIMITS.hashtags, `Use ${LIMITS.hashtags} characters or fewer.`)
      .regex(/^(#[\p{L}\p{M}\p{N}_]+( |$))*$/u, "Use only letters, numbers and underscores in hashtags."),
  );

const Options = z
  .array(z.object({ text: text(LIMITS.option), isCorrect: z.boolean() }))
  .max(MAX_OPTIONS, `Use ${MAX_OPTIONS} options or fewer.`)
  .transform((options) => options.filter((o) => o.text))
  .refine((options) => !options.length || options.filter((o) => o.isCorrect).length === 1, "Mark one option with text as correct.");

/** Only the title is required, because a draft can be unfinished. */
export const ContentInput = z
  .object({
    title: text(LIMITS.title).min(1, "Enter a title."),
    category: z.enum(CATEGORIES),
    type: z.enum(PUZZLE_TYPES),
    difficulty: z.enum(DIFFICULTIES),
    question: text(LIMITS.question),
    answer: text(LIMITS.answer),
    explanation: text(LIMITS.explanation),
    caption: text(LIMITS.caption),
    hashtags: Hashtags,
    imageId: z.string().min(1).max(64).nullable(),
    options: z.unknown(),
  })
  .transform((input, ctx) => {
    // Other puzzle types have no options, so hidden ones are dropped instead of checked.
    if (input.type !== "MULTIPLE_CHOICE") return { ...input, options: [] };
    const options = Options.safeParse(input.options);
    if (options.success) return { ...input, options: options.data };
    ctx.addIssue({ code: "custom", path: ["options"], message: options.error.issues[0].message });
    return z.NEVER;
  });
export type ContentInput = z.output<typeof ContentInput>;

const Id = z.string().min(1).max(64);

export const CreateRequest = z.object({ status: z.enum(["IDEA", "DRAFT"]), content: ContentInput });
export const DeleteRequest = z.object({ id: Id });
export const StepRequest = z.object({ id: Id, version: z.coerce.date(), to: z.enum(APPROVAL_STEPS) });
export const UpdateRequest = z.object({ id: Id, version: z.coerce.date(), content: ContentInput });
