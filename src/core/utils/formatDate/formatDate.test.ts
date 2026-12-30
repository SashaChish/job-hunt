import { describe, expect, it } from 'vitest';
import {
  dayOfMonth,
  calendarDaysSince,
  daysSince,
  formatClockTime,
  formatDayDate,
  formatLongDate,
  formatMonth,
  formatShortDate,
  formatTimeAgo,
  shortMonth,
  todayLocalDate,
} from './index';

describe('date formats', () => {
  it('formats a date in English', () => {
    expect(formatDayDate('2026-12-15')).toBe('Tue, 15 Dec 2026');
    expect(formatShortDate('2026-12-15')).toBe('Tue 15');
    expect(formatLongDate('2026-12-15')).toBe('15 Dec 2026');
    expect(shortMonth('2026-12-15')).toBe('Dec');
    expect(dayOfMonth('2026-12-15')).toBe(15);
  });

  it('writes the local time of a moment as hours and minutes', () => {
    expect(formatClockTime(new Date(2026, 11, 15, 9, 5))).toBe('09:05');
    expect(formatClockTime(new Date(2026, 11, 15, 0, 0))).toBe('00:00');
    expect(formatClockTime(new Date(2026, 11, 15, 23, 59))).toBe('23:59');
  });

  it('names a month with its year', () => {
    expect(formatMonth('2026-12')).toBe('December 2026');
    expect(formatMonth('2027-01')).toBe('January 2027');
  });

  it('writes the local date in the file name format', () => {
    expect(todayLocalDate(new Date(2026, 11, 15, 0, 5))).toBe('2026-12-15');
    expect(todayLocalDate(new Date(2026, 0, 3, 23, 55))).toBe('2026-01-03');
  });
});

describe('elapsed time', () => {
  const now = new Date('2026-12-15T12:00:00');

  it('counts whole days and never goes below zero', () => {
    expect(daysSince('2026-12-05T12:00:00', now)).toBe(10);
    expect(daysSince('2026-12-15T18:00:00', now)).toBe(0);
  });

  it('counts calendar days for today and yesterday, whatever the hour', () => {
    const morning = new Date(2026, 11, 16, 9, 0);

    expect(calendarDaysSince(new Date(2026, 11, 15, 23, 30).toISOString(), morning)).toBe(1);
    expect(calendarDaysSince(new Date(2026, 11, 16, 0, 5).toISOString(), morning)).toBe(0);
    expect(
      calendarDaysSince(new Date(2026, 2, 28, 12, 0).toISOString(), new Date(2026, 2, 30, 12, 0)),
    ).toBe(2);
    expect(calendarDaysSince(new Date(2026, 11, 17, 8, 0).toISOString(), morning)).toBe(0);
  });

  it('names today, yesterday and longer periods', () => {
    expect(formatTimeAgo(0)).toBe('today');
    expect(formatTimeAgo(1)).toBe('yesterday');
    expect(formatTimeAgo(10)).toBe('10 days ago');
  });
});
