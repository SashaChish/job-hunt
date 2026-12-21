const DAY_IN_MS = 86_400_000;
const RELATIVE_DAYS = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const parseDate = (date: string): Date => new Date(`${date}T00:00:00`);

export const formatDayDate = (date: string): string =>
  parseDate(date).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export const formatShortDate = (date: string): string =>
  parseDate(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });

export const formatLongDate = (date: string): string =>
  parseDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const shortMonth = (date: string): string =>
  parseDate(date).toLocaleDateString('en-GB', { month: 'short' });

/** "December 2026" for a month given as YYYY-MM. */
export const formatMonth = (month: string): string =>
  parseDate(`${month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export const dayOfMonth = (date: string): number => parseDate(date).getDate();

export const todayLocalDate = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** Whole days between a moment and now, never negative. */
export const daysSince = (moment: string, now = new Date()): number =>
  Math.max(0, Math.floor((now.getTime() - new Date(moment).getTime()) / DAY_IN_MS));

/** "today", "yesterday" or "N days ago". */
export const formatTimeAgo = (days: number): string => RELATIVE_DAYS.format(-days, 'day');

export const uniqueSorted = (values: readonly string[]): string[] =>
  [...new Set(values)].toSorted();
