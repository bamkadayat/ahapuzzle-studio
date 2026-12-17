import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE } from "@/lib/defaults";
import { dayKey, formatTime, monthRange, monthWeeks, parseMonth, shiftMonth, startOfDay } from "@/lib/dates";

describe("time zones", () => {
  it("puts one moment on different days in different zones", () => {
    const at = new Date("2026-12-31T23:30:00Z");
    expect(dayKey(at, "UTC")).toBe("2026-12-31");
    expect(dayKey(at, "Europe/Oslo")).toBe("2027-01-01");
    expect(dayKey(at, "America/New_York")).toBe("2026-12-31");
  });

  it("follows daylight saving time", () => {
    expect(formatTime(new Date("2026-01-15T12:00:00Z"), "Europe/Oslo")).toMatch(/^1:00/);
    expect(formatTime(new Date("2026-07-15T12:00:00Z"), "Europe/Oslo")).toMatch(/^2:00/);
  });

  it("changes at the exact moment Oslo does", () => {
    // Clocks go forward on 28 March 2027 and back on 31 October 2027, both at 01:00 UTC.
    const at = (iso: string) => formatTime(new Date(iso), DEFAULT_TIME_ZONE);
    expect([at("2027-03-28T00:59:00Z"), at("2027-03-28T01:00:00Z")]).toEqual([
      expect.stringMatching(/^1:59.AM$/),
      expect.stringMatching(/^3:00.AM$/),
    ]);
    expect([at("2027-10-31T00:59:00Z"), at("2027-10-31T01:00:00Z")]).toEqual([
      expect.stringMatching(/^2:59.AM$/),
      expect.stringMatching(/^2:00.AM$/),
    ]);
  });
});

describe("months", () => {
  it("starts weeks on Monday and covers every day once", () => {
    const weeks = monthWeeks("2026-12");
    expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(monthWeeks("2028-02").flat().filter(Boolean)).toHaveLength(29);
  });

  it("crosses year boundaries", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("rejects malformed months from the URL", () => {
    for (const bad of ["2026-13", "2026-00", "2026-1", "0000-01", "<script>", "", undefined, ["2026-12"]])
      expect(parseMonth(bad)).toBeUndefined();
    expect(parseMonth("2026-12")).toBe("2026-12");
  });
});

describe("start of a day and month", () => {
  it("uses the offset in force at that midnight, also on days the clocks change", () => {
    const start = (day: string) => startOfDay(day, "Europe/Oslo").toISOString();
    expect(start("2026-12-17")).toBe("2026-12-16T23:00:00.000Z");
    expect(start("2026-07-01")).toBe("2026-06-30T22:00:00.000Z");
    expect(start("2027-03-28")).toBe("2027-03-27T23:00:00.000Z");
    expect(start("2027-03-29")).toBe("2027-03-28T22:00:00.000Z");
    expect(start("2027-10-31")).toBe("2027-10-30T22:00:00.000Z");
    expect(start("2027-11-01")).toBe("2027-10-31T23:00:00.000Z");
    expect(startOfDay("2026-12-17", "America/New_York").toISOString()).toBe("2026-12-17T05:00:00.000Z");
  });

  it("covers a month that starts in summer time and ends in winter time", () => {
    const { from, to } = monthRange("2027-10", "Europe/Oslo");
    expect([from.toISOString(), to.toISOString()]).toEqual(["2027-09-30T22:00:00.000Z", "2027-10-31T23:00:00.000Z"]);
  });
});
