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

export const formatMonth = (month: string): string =>
  parseDate(`${month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export const formatClockTime = (moment: Date): string =>
  `${String(moment.getHours()).padStart(2, '0')}:${String(moment.getMinutes()).padStart(2, '0')}`;

export const dayOfMonth = (date: string): number => parseDate(date).getDate();

export const todayLocalDate = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

export const daysSince = (moment: string, now = new Date()): number =>
  Math.max(0, Math.floor((now.getTime() - new Date(moment).getTime()) / DAY_IN_MS));

/** Through UTC, so a change of the clock in spring or autumn does not count. */
const calendarDay = (moment: Date): number =>
  Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate()) / DAY_IN_MS;

export const calendarDaysSince = (moment: string, now = new Date()): number =>
  Math.max(0, calendarDay(now) - calendarDay(new Date(moment)));

export const formatTimeAgo = (days: number): string => RELATIVE_DAYS.format(-days, 'day');
