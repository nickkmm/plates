// Date-only "YYYY-MM-DD" strings for date filters and their presets, always
// on the America/Bogota calendar, whatever the machine's time zone.

export type DateRange = { from: string; to: string };

const bogotaDay = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Bogota: at 2026-12-01T03:00:00Z it is "2026-11-30". */
export function todayInBogota(now: Date = new Date()): string {
  const p = Object.fromEntries(bogotaDay.formatToParts(now).map((part) => [part.type, part.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const bogotaHour = new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", hour: "2-digit", hourCycle: "h23" });

/** The hour (0 to 23) in Bogota: at 2026-12-01T03:00:00Z it is 22. */
export function hourInBogota(now: Date = new Date()): number {
  return Number(bogotaHour.format(now));
}

// Calendar arithmetic on the day itself, in UTC, so no offset can shift it.
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Only today. */
export function todayRange(today: string): DateRange {
  return { from: today, to: today };
}

/** Only the day before today. */
export function yesterdayRange(today: string): DateRange {
  const yesterday = addDays(today, -1);
  return { from: yesterday, to: yesterday };
}

/** From this week's Monday to today. */
export function thisWeekRange(today: string): DateRange {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  return { from: addDays(today, -((weekday + 6) % 7)), to: today };
}

/** From the 1st of this month to today. */
export function thisMonthRange(today: string): DateRange {
  return { from: `${today.slice(0, 8)}01`, to: today };
}
