/**
 * Returns YYYY-MM-DD for the given Date in the target IANA timezone.
 */
export function getLocalDateString(date: Date = new Date(), timezone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || undefined,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

/**
 * Parses YYYY-MM-DD at UTC noon to avoid daylight saving / timezone boundary drift.
 */
export function parseDateStrUtcNoon(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

/**
 * Returns day of week (0 = Sunday .. 6 = Saturday) for a YYYY-MM-DD string.
 */
export function getDayOfWeek(dateStr: string): number {
  return parseDateStrUtcNoon(dateStr).getUTCDay();
}

/**
 * Shifts a YYYY-MM-DD string by deltaDays (positive or negative).
 */
export function shiftDate(dateStr: string, deltaDays: number): string {
  const d = parseDateStrUtcNoon(dateStr);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns a chronological array of `days` YYYY-MM-DD strings ending on `endDateStr`.
 */
export function getDateRange(endDateStr: string, days: number): string[] {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    result.push(shiftDate(endDateStr, -i));
  }
  return result;
}

/**
 * Formats a YYYY-MM-DD string into a human-friendly localized date string.
 */
export function formatDisplayDate(
  dateStr: string,
  lang: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }
): string {
  const locale = lang === 'he' ? 'he-IL' : lang;
  const d = parseDateStrUtcNoon(dateStr);
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(d);
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(d);
  }
}

export function epochToDateString(epochMs: number, timezone?: string): string {
  return getLocalDateString(new Date(epochMs), timezone);
}
