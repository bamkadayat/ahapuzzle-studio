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

/** What content still needs before it can be reviewed or approved, as in "an answer". */
export function missingForReview(
  c: Pick<Content, "format" | "script" | "video" | "type" | "question" | "answer" | "caption" | "options" | "image">,
): string[] {
  const missing: string[] = [];
  if (!c.question && !c.image) missing.push("a question or an image");
  if (c.type === "MULTIPLE_CHOICE" && c.options.length < 2) missing.push("at least two options");
  if (!c.answer) missing.push("an answer");
  if (c.format === "REEL" && !c.script?.scenes.length) missing.push("a script with at least one scene");
  if (c.format === "REEL" && !c.video) missing.push("a video");
  if (!c.caption) missing.push("a caption");
  return missing;
}
