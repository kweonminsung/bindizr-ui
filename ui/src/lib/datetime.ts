export function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function parseUtcDay(value: string | undefined, label: string) {
  if (!value) return undefined;

  const date = new Date(`${value}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error(
      `${label} must be a valid UTC date with a four-digit year.`,
    );
  }
  return date;
}

/** Convert inclusive UTC calendar days to the API's half-open time window. */
export function toUtcDateRange({
  since,
  until,
}: {
  since?: string;
  until?: string;
}) {
  const start = parseUtcDay(since, "Start date");
  const end = parseUtcDay(until, "End date");
  if (start && end && start > end) {
    throw new Error("Start date must be on or before the end date.");
  }
  if (end) {
    end.setUTCDate(end.getUTCDate() + 1);
    if (end.getUTCFullYear() > 9999) {
      throw new Error("End date must be December 30, 9999 or earlier.");
    }
  }
  return { since: start?.toISOString(), until: end?.toISOString() };
}
