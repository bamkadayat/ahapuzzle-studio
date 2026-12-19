import type { Content, Status } from "./domain";

/**
 * Every allowed status change. Anything missing here is forbidden.
 * Each change needs an explicit administrator action; nothing runs on a timer.
 */
const TRANSITIONS: Record<Status, readonly Status[]> = {
  IDEA: ["DRAFT"],
  DRAFT: ["READY_FOR_REVIEW"],
  READY_FOR_REVIEW: ["APPROVED", "DRAFT"],
  APPROVED: ["SCHEDULED", "PUBLISHED", "DRAFT"],
  SCHEDULED: ["PUBLISHED", "APPROVED"],
  PUBLISHED: [],
};

export function canTransition(from: Status, to: Status): boolean {
  return TRANSITIONS[from].includes(to);
}

/**
 * Editing approved content sends it back to DRAFT, so approval always covers
 * the final text. Scheduled and published posts are locked.
 */
export function editRule(status: Status): "free" | "returns-to-draft" | "locked" {
  if (status === "SCHEDULED" || status === "PUBLISHED") return "locked";
  return status === "APPROVED" ? "returns-to-draft" : "free";
}

/** Scheduled and published content stays, so a live post never loses its record. */
export const DELETABLE: readonly Status[] = ["IDEA", "DRAFT", "READY_FOR_REVIEW", "APPROVED"];

/** The steps of an approval. Scheduling and publishing have their own rules. */
export const APPROVAL_STEPS = ["DRAFT", "READY_FOR_REVIEW", "APPROVED"] as const;
export type ApprovalStep = (typeof APPROVAL_STEPS)[number];

/** Leaving SCHEDULED also has to cancel the schedule, so it isn't an approval step. */
export function canStep(from: Status, to: ApprovalStep): boolean {
  return from !== "SCHEDULED" && canTransition(from, to);
}

/**
 * What content still needs before it can be reviewed, approved or published,
 * as in "a caption". Only what Facebook shows is required: the image or video,
 * the caption and the hashtags. The answer, explanation and script are optional.
 */
export function missingForReview(
  c: Pick<Content, "format" | "video" | "type" | "question" | "caption" | "hashtags" | "options" | "image">,
): string[] {
  const missing: string[] = [];
  if (c.format === "REEL") {
    if (!c.video) missing.push("a video");
  } else if (!c.image) {
    // Without an image, the question and its options are what Facebook shows.
    if (!c.question.trim()) missing.push("an image");
    else if (c.type === "MULTIPLE_CHOICE" && c.options.filter((o) => o.text.trim()).length < 2) missing.push("at least two options");
  }
  if (!c.caption.trim()) missing.push("a caption");
  if (!c.hashtags.trim()) missing.push("hashtags");
  return missing;
}
