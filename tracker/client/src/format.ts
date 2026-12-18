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
