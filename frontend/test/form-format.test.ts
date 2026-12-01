import { describe, expect, it } from "vitest";
import {
  thisMonthRange,
  thisWeekRange,
  todayInBogota,
  todayRange,
  yesterdayRange,
} from "@/lib/dates";
import { formatMoneyInput, normalizePlate, parseMoney } from "@/lib/format";

describe("normalizePlate", () => {
  it("uppercases and removes whitespace and dashes", () => {
    expect(normalizePlate("abc 123")).toBe("ABC123");
    expect(normalizePlate("abc-123")).toBe("ABC123");
    expect(normalizePlate(" ABC123 ")).toBe("ABC123");
  });
});

describe("parseMoney", () => {
  it("keeps only the digits", () => {
    expect(parseMoney("130.000")).toBe(130000);
    expect(parseMoney("$ 1.500")).toBe(1500);
    expect(parseMoney("0")).toBe(0);
  });

  it("is null without digits", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("$ .")).toBeNull();
  });
});

describe("formatMoneyInput", () => {
  it("groups thousands with dots and no currency sign", () => {
    expect(formatMoneyInput(130000)).toBe("130.000");
    expect(formatMoneyInput(1234567)).toBe("1.234.567");
    expect(formatMoneyInput(0)).toBe("0");
    expect(formatMoneyInput(null)).toBe("");
  });
});

describe("todayInBogota", () => {
  it("is the Bogota day, not the UTC one", () => {
    expect(todayInBogota(new Date("2026-12-01T03:00:00Z"))).toBe("2026-11-30");
    expect(todayInBogota(new Date("2026-12-01T05:00:00Z"))).toBe("2026-12-01");
  });
});

describe("date presets", () => {
  it("today and yesterday are single days", () => {
    expect(todayRange("2026-03-01")).toEqual({ from: "2026-03-01", to: "2026-03-01" });
    expect(yesterdayRange("2026-03-01")).toEqual({ from: "2026-02-28", to: "2026-02-28" });
  });

  it("the week runs from Monday to today", () => {
    // 2026-11-30 is a Monday and 2026-12-06 a Sunday.
    expect(thisWeekRange("2026-11-30")).toEqual({ from: "2026-11-30", to: "2026-11-30" });
    expect(thisWeekRange("2026-12-03")).toEqual({ from: "2026-11-30", to: "2026-12-03" });
    expect(thisWeekRange("2026-12-06")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
  });

  it("the month runs from the 1st to today", () => {
    expect(thisMonthRange("2026-12-17")).toEqual({ from: "2026-12-01", to: "2026-12-17" });
  });
});
