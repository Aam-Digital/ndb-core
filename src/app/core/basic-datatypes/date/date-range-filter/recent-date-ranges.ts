/** A recently applied, complete custom date filter (calendar dates, not timestamps). */
export interface RecentDateRange {
  start: string;
  end: string;
}

const MAX_RECENT_RANGES = 5;

type HistoryStorage = Pick<Storage, "getItem" | "setItem">;

function storageKey(accountId: string): string {
  // Account IDs are distinct from linked entity IDs used by the earlier draft.
  return `recent-date-ranges:account:${accountId}`;
}

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function isValidRange(value: unknown): value is RecentDateRange {
  if (!value || typeof value !== "object") {
    return false;
  }
  const { start, end } = value as Partial<RecentDateRange>;
  return isCalendarDate(start) && isCalendarDate(end) && start <= end;
}

function uniqueRanges(ranges: RecentDateRange[]): RecentDateRange[] {
  const seen = new Set<string>();
  return ranges
    .filter(({ start, end }) => {
      const key = `${start}:${end}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, MAX_RECENT_RANGES);
}

export function loadRecentDateRanges(
  storage: HistoryStorage,
  accountId: string | undefined,
): RecentDateRange[] {
  if (!accountId) {
    return [];
  }

  try {
    const stored: unknown = JSON.parse(
      storage.getItem(storageKey(accountId)) ?? "[]",
    );
    if (!Array.isArray(stored)) {
      return [];
    }

    return uniqueRanges(
      stored.filter(isValidRange).map(({ start, end }) => ({ start, end })),
    );
  } catch {
    // Invalid or unavailable browser storage must not break date filtering.
    return [];
  }
}

export function rememberDateRange(
  storage: HistoryStorage,
  accountId: string | undefined,
  values: string[],
): void {
  // Presets, "All", "no date defined", and incomplete ranges are not stored.
  if (!accountId || values.length !== 2) {
    return;
  }

  const [start, end] = values;
  const range = { start, end };
  if (!isValidRange(range)) {
    return;
  }

  const updated = uniqueRanges([
    range,
    ...loadRecentDateRanges(storage, accountId),
  ]);
  try {
    storage.setItem(storageKey(accountId), JSON.stringify(updated));
  } catch {
    // A storage failure should not prevent the selected filter from being applied.
  }
}
