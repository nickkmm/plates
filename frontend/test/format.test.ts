import { describe, expect, it } from "vitest";
import { formatCurrency, formatDate, formatDateTime, formatPlate } from "@/lib/format";

describe("formatCurrency", () => {
  it("formats COP with no decimals and dots as thousands separator", () => {
    expect(formatCurrency(130000)).toBe("$\u00a0130.000");
    expect(formatCurrency(0)).toBe("$\u00a00");
    expect(formatCurrency(-5000)).toBe("-$\u00a05.000");
    expect(formatCurrency(1234567)).toBe("$\u00a01.234.567");
  });

  it("rounds to the peso", () => {
    expect(formatCurrency(999.5)).toBe("$\u00a01.000");
    expect(formatCurrency(1000.4)).toBe("$\u00a01.000");
    expect(formatCurrency(-0.4)).toBe("$\u00a00");
  });
});

describe("formatDate", () => {
  it("shows a UTC instant on its Bogota day", () => {
    expect(formatDate("2026-03-01T03:00:00Z")).toBe("28/02/2026");
    expect(formatDate(new Date("2026-03-01T05:00:00Z"))).toBe("01/03/2026");
  });

  it("keeps a date-only string on its calendar day", () => {
    expect(formatDate("2026-03-01")).toBe("01/03/2026");
    expect(formatDate("2026-12-31")).toBe("31/12/2026");
  });
});

describe("formatDateTime", () => {
  it("shows the Bogota date and 24 h time", () => {
    expect(formatDateTime("2026-03-01T03:00:00Z")).toBe("28/02/2026 22:00");
    expect(formatDateTime("2026-03-01T18:05:00Z")).toBe("01/03/2026 13:05");
  });
});

describe("formatPlate", () => {
  it("trims, uppercases and collapses inner whitespace", () => {
    expect(formatPlate("  abc123 ")).toBe("ABC123");
    expect(formatPlate("abc   12d")).toBe("ABC 12D");
  });
});
