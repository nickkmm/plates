// The one place that formats values for the screen (docs/FRONTEND.md,
// "Rules"): COP currency, dates in America/Bogota, and plate numbers. The
// results never depend on the machine's time zone or locale.

const TIME_ZONE = "America/Bogota";
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const dateTimeParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// "1234567" -> "1.234.567": dots as the COP thousands separator.
function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** COP with no decimals: 130000 -> "$\u00a0130.000", -5000 -> "-$\u00a05.000". */
export function formatCurrency(value: number): string {
  const pesos = Math.round(value);
  const digits = groupThousands(Math.abs(pesos).toString());
  return `${pesos < 0 ? "-" : ""}$\u00a0${digits}`;
}

/** Whole pesos from typed text, digits only: "$ 1.500" -> 1500, "" -> null. */
export function parseMoney(text: string): number | null {
  const digits = text.replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
}

/** The text of a money field, with no currency sign: 130000 -> "130.000", null -> "". */
export function formatMoneyInput(value: number | null): string {
  return value === null ? "" : groupThousands(value.toString());
}

// A date-only string is that calendar day at Bogota midnight (UTC-5, no DST),
// so it is never shifted to the day before.
function bogotaParts(value: Date | string): Record<string, string> {
  const date =
    typeof value === "string" && DATE_ONLY.test(value)
      ? new Date(`${value}T00:00:00-05:00`)
      : new Date(value);
  return Object.fromEntries(
    dateTimeParts.formatToParts(date).map((part) => [part.type, part.value]),
  );
}

/** dd/mm/yyyy in America/Bogota. */
export function formatDate(value: Date | string): string {
  const p = bogotaParts(value);
  return `${p.day}/${p.month}/${p.year}`;
}

/** dd/mm/yyyy HH:mm (24 h) in America/Bogota. */
export function formatDateTime(value: Date | string): string {
  const p = bogotaParts(value);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/** Trimmed, uppercased, inner whitespace collapsed; no separator added. */
export function formatPlate(number: string): string {
  return number.trim().replace(/\s+/g, " ").toUpperCase();
}

/** A typed plate number as stored: uppercased, no whitespace and no dashes. */
export function normalizePlate(text: string): string {
  return text.replace(/[\s-]+/g, "").toUpperCase();
}
