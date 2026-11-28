/**
 * Timezone is IST (Asia/Kolkata).
 * All "today" logic must use IST, not UTC.
 */

export const IST_TIMEZONE = "Asia/Kolkata";

/**
 * Returns today's date in IST formatted as YYYY-MM-DD.
 * Can accept an optional Date object for deterministic testing.
 */
export function todayIST(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Adds an integer number of days to an IST date string (YYYY-MM-DD)
 * and returns the resulting date string in YYYY-MM-DD.
 */
export function addDaysIST(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  // Construct using UTC midday to avoid DST/offset shifts
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  utcDate.setUTCDate(utcDate.getUTCDate() + days);
  const year = utcDate.getUTCFullYear();
  const month = String(utcDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utcDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns the number of days between two YYYY-MM-DD dates (d2 - d1).
 */
export function diffDaysIST(d1Str: string, d2Str: string): number {
  const [y1, m1, day1] = d1Str.split("-").map(Number);
  const [y2, m2, day2] = d2Str.split("-").map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, day1);
  const utc2 = Date.UTC(y2, m2 - 1, day2);
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((utc2 - utc1) / msPerDay);
}

/**
 * Formats a YYYY-MM-DD string into a readable format e.g. "Nov 28, 2026"
 */
export function formatISTDate(dateStr: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

