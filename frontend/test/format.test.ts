import { describe, expect, it } from "vitest";
import { formatCurrency, formatDate, formatDateTime, formatDayMonth, formatLongDate, formatNumber, formatPlate, formatRelativeTime } from "@/lib/format";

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

  it("reads a time without an offset, as the API stores it, as UTC", () => {
    expect(formatDateTime("2026-12-21T20:24:39.768765")).toBe("21/12/2026 15:24");
    expect(formatDateTime("2026-12-22T03:10:00")).toBe("21/12/2026 22:10");
    expect(formatDateTime("2026-12-21T15:24:00-05:00")).toBe("21/12/2026 15:24");
  });
});

describe("formatPlate", () => {
  it("trims, uppercases and collapses inner whitespace", () => {
    expect(formatPlate("  abc123 ")).toBe("ABC123");
    expect(formatPlate("abc   12d")).toBe("ABC 12D");
  });
});

describe("formatNumber", () => {
  it("groups thousands with dots", () => {
    expect([0, 999, 1234, -1234567].map(formatNumber)).toEqual(["0", "999", "1.234", "-1.234.567"]);
  });
});

describe("formatLongDate", () => {
  it("writes the Bogota day in words", () => {
    expect(formatLongDate("2025-11-26")).toBe("Miércoles 26 de noviembre");
    expect(formatLongDate("2026-03-01T03:00:00Z")).toBe("Sábado 28 de febrero");
    expect(formatLongDate("2026-03-01")).toBe("Domingo 1 de marzo");
  });
});

describe("formatDayMonth", () => {
  it("shows dd/mm of the Bogota day", () => {
    expect(formatDayMonth("2026-11-26")).toBe("26/11");
    expect(formatDayMonth("2026-03-01T03:00:00Z")).toBe("28/02");
  });
});

describe("formatRelativeTime", () => {
  // 10:30 in Bogota.
  const now = new Date("2026-11-26T15:30:00Z");

  it.each([
    ["2026-11-26T15:30:20Z", "hace un momento"],
    ["2026-11-26T15:29:01Z", "hace un momento"],
    ["2026-11-26T15:29:00Z", "hace 1 min"],
    ["2026-11-26T14:30:01Z", "hace 59 min"],
    ["2026-11-26T14:30:00Z", "hace 1 h"],
    ["2026-11-26T05:00:00Z", "hace 10 h"],
    ["2026-11-26T04:59:59Z", "ayer"],
    ["2026-11-25T05:00:00Z", "ayer"],
    ["2026-11-25T04:59:59Z", "24/11/2026"],
  ])("shows %s as %s", (at, text) => {
    expect(formatRelativeTime(at, now)).toBe(text);
  });

  it("keeps the minutes just after midnight", () => {
    expect(formatRelativeTime("2026-11-26T04:55:00Z", new Date("2026-11-26T05:05:00Z"))).toBe("hace 10 min");
  });
});
