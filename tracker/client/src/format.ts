// Shared formatting helpers.

/**
 * "2026-03-15" -> "15 Mar 2026". The date is read and formatted in UTC so the
 * viewer's time zone can never move it to a different day.
 */
export function formatDueDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

/**
 * Today's date ("YYYY-MM-DD") in the given time zone. The server works out the
 * dashboard's "today" the same way, so both pages always agree on what is late.
 */
export function todayIn(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Whole days from `from` to `to` (both "YYYY-MM-DD"); negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export type DueTone = "late" | "soon" | "normal";

/**
 * A due date in words: "Due today", "Due in 3 days", "12 days late".
 * Dates more than two weeks away keep the plain date, and done tasks are never late.
 */
export function describeDue(dueDate: string, today: string, done: boolean): { text: string; tone: DueTone } {
  const days = daysBetween(today, dueDate);
  if (done || days > 14) return { text: `Due ${formatDueDate(dueDate)}`, tone: "normal" };
  if (days < 0) return { text: days === -1 ? "1 day late" : `${-days} days late`, tone: "late" };
  if (days === 0) return { text: "Due today", tone: "soon" };
  if (days === 1) return { text: "Due tomorrow", tone: "soon" };
  return { text: `Due in ${days} days`, tone: days <= 3 ? "soon" : "normal" };
}
