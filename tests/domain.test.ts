import { describe, expect, it } from "vitest";
import { engagementRate } from "@/lib/domain";
import { buildSampleData } from "@/server/data/sample";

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

describe("sample data", () => {
  const { contents } = buildSampleData(new Date("2026-12-17T12:00:00Z"));

  it("follows the workflow's own rules", () => {
    for (const c of contents) {
      expect(Boolean(c.scheduledAt), c.title).toBe(c.status === "SCHEDULED");
      expect(Boolean(c.publishedAt), c.title).toBe(c.status === "PUBLISHED");
      expect(Boolean(c.approvedAt), c.title).toBe(["APPROVED", "SCHEDULED", "PUBLISHED"].includes(c.status));
      if (c.type === "MULTIPLE_CHOICE") expect(c.options.filter((o) => o.isCorrect), c.title).toHaveLength(1);
    }
  });
});
