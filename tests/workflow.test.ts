import { describe, expect, it } from "vitest";
import { STATUSES } from "@/lib/domain";
import { canTransition, editRule } from "@/lib/workflow";

describe("status changes", () => {
  it("allows exactly the documented changes and nothing else", () => {
    const allowed = STATUSES.flatMap((from) =>
      STATUSES.filter((to) => canTransition(from, to)).map((to) => `${from} > ${to}`),
    );
    expect(allowed.sort()).toEqual(
      [
        "IDEA > DRAFT",
        "DRAFT > READY_FOR_REVIEW",
        "READY_FOR_REVIEW > APPROVED",
        "READY_FOR_REVIEW > DRAFT",
        "APPROVED > SCHEDULED",
        "APPROVED > PUBLISHED",
        "APPROVED > DRAFT",
        "SCHEDULED > PUBLISHED",
        "SCHEDULED > APPROVED",
      ].sort(),
    );
  });

  it("locks scheduled and published content, and un-approves edited content", () => {
    expect(STATUSES.map(editRule)).toEqual(["free", "free", "free", "returns-to-draft", "locked", "locked"]);
  });
});
