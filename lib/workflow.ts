import type { Status } from "./domain";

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
