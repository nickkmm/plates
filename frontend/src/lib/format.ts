// The one place that formats values for the screen (docs/FRONTEND.md,
// "Rules"): COP currency, dates in America/Bogota, and plate numbers. The
// results never depend on the machine's time zone or locale.

export function foldText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().trim();
}

const TIME_ZONE = "America/Bogota";
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HAS_OFFSET = /(?:Z|[+-]\d{2}:?\d{2})$/i;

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

/** A whole number with dots for thousands: 1234 -> "1.234". */
export function formatNumber(value: number): string {
  return `${value < 0 ? "-" : ""}${groupThousands(Math.abs(value).toString())}`;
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

function toInstant(value: Date | string): Date {
  if (typeof value !== "string") return value;
  if (DATE_ONLY.test(value)) return new Date(`${value}T00:00:00-05:00`);
  return new Date(HAS_OFFSET.test(value) ? value : `${value}Z`);
}

function bogotaParts(value: Date | string): Record<string, string> {
  return Object.fromEntries(
    dateTimeParts.formatToParts(toInstant(value)).map((part) => [part.type, part.value]),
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

// Intl's es-CO text varies between ICU versions ("miércoles, 26 de
// noviembre"), so the words are ours.
const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** The date in words, in America/Bogota: "Miércoles 26 de noviembre". */
export function formatLongDate(value: Date | string): string {
  const p = bogotaParts(value);
  const weekday = new Date(`${p.year}-${p.month}-${p.day}T00:00:00Z`).getUTCDay();
  return `${WEEKDAYS[weekday]} ${Number(p.day)} de ${MONTHS[Number(p.month) - 1]}`;
}

/** dd/mm in America/Bogota. */
export function formatDayMonth(value: Date | string): string {
  const p = bogotaParts(value);
  return `${p.day}/${p.month}`;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * How long ago an instant was: "hace un momento" (also for a clock slightly
 * behind the server's), "hace 5 min", "hace 3 h" on the same Bogota day,
 * "ayer", then dd/mm/yyyy.
 */
export function formatRelativeTime(value: Date | string, now: Date = new Date()): string {
  const instant = toInstant(value);
  const minutes = Math.floor((now.getTime() - instant.getTime()) / MINUTE_MS);
  if (minutes < 1) return "hace un momento";
  if (minutes < 60) return `hace ${minutes} min`;
  const day = formatDate(instant);
  if (day === formatDate(now)) return `hace ${Math.floor(minutes / 60)} h`;
  // Bogota has no DST, so 24 h back is always the calendar day before.
  if (day === formatDate(new Date(now.getTime() - DAY_MS))) return "ayer";
  return day;
}
