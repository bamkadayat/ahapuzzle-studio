import { describe, expect, it } from "vitest";
import { engagementRate } from "@/lib/domain";

describe("engagement rate", () => {
  const base = { reach: 200, views: 300, reactions: 10, comments: 6, shares: 4 };

  it("divides interactions by reach", () => expect(engagementRate(base)).toBe(0.1));
  it("treats zero as a real value", () =>
    expect(engagementRate({ ...base, reactions: 0, comments: 0, shares: 0 })).toBe(0));
  it("is unavailable when any part is missing or reach is zero", () => {
    expect(engagementRate({ ...base, shares: null })).toBeNull();
    expect(engagementRate({ ...base, reach: null })).toBeNull();
    expect(engagementRate({ ...base, reach: 0 })).toBeNull();
  });
});
