import { describe, expect, it } from 'vitest';
import { monthBounds, monthOf, monthToShow, shiftMonth, weeksOfMonth, yearsBetween } from './index';

describe('monthOf', () => {
  it('takes the year and the month of a date', () => {
    expect(monthOf('2026-12-15')).toBe('2026-12');
  });
});

describe('yearsBetween', () => {
  it('lists every year from the first month to the last, and one when both are in the same year', () => {
    expect(yearsBetween('2025-03', '2027-01')).toEqual([2025, 2026, 2027]);
    expect(yearsBetween('2026-11', '2026-12')).toEqual([2026]);
  });
});

describe('shiftMonth', () => {
  it('moves to the month after and the month before', () => {
    expect(shiftMonth('2026-06', 1)).toBe('2026-07');
    expect(shiftMonth('2026-06', -1)).toBe('2026-05');
  });

  it('crosses the end and the start of a year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('weeksOfMonth', () => {
  it('leaves empty the days of the month before, with the week starting on a Monday', () => {
    expect(weeksOfMonth('2026-12')).toEqual([
      [null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'],
      [
        '2026-12-07',
        '2026-12-08',
        '2026-12-09',
        '2026-12-10',
        '2026-12-11',
        '2026-12-12',
        '2026-12-13',
      ],
      [
        '2026-12-14',
        '2026-12-15',
        '2026-12-16',
        '2026-12-17',
        '2026-12-18',
        '2026-12-19',
        '2026-12-20',
      ],
      [
        '2026-12-21',
        '2026-12-22',
        '2026-12-23',
        '2026-12-24',
        '2026-12-25',
        '2026-12-26',
        '2026-12-27',
      ],
      ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null],
    ]);
  });

  it('has a sixth week when the month starts on a Sunday', () => {
    const weeks = weeksOfMonth('2026-11');

    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(weeks.at(-1)).toEqual(['2026-11-30', null, null, null, null, null, null]);
  });

  it('has four weeks when the month starts on a Monday and has 28 days', () => {
    const weeks = weeksOfMonth('2027-02');

    expect(weeks).toHaveLength(4);
    expect(weeks.flat().filter((day) => day === null)).toEqual([]);
  });

  it('counts the 29th day of February of a leap year', () => {
    const weeks = weeksOfMonth('2028-02');

    expect(weeks).toHaveLength(5);
    expect(weeks.at(-1)).toEqual(['2028-02-28', '2028-02-29', null, null, null, null, null]);
  });
});

describe('monthToShow', () => {
  const FIRST_REPORT = '2026-11-03';
  const TODAY = '2026-12-21';

  it('shows the month the address asks for', () => {
    expect(monthToShow('2026-11', FIRST_REPORT, TODAY)).toBe('2026-11');
    expect(monthToShow('2026-12', FIRST_REPORT, TODAY)).toBe('2026-12');
  });

  it('shows the month of today when the address asks for none, or for no month', () => {
    expect(monthToShow(null, FIRST_REPORT, TODAY)).toBe('2026-12');
    expect(monthToShow('abc', FIRST_REPORT, TODAY)).toBe('2026-12');
    expect(monthToShow('2026-13', FIRST_REPORT, TODAY)).toBe('2026-12');
    expect(monthToShow('2026-1', FIRST_REPORT, TODAY)).toBe('2026-12');
  });

  it('keeps the month between the first report and today', () => {
    expect(monthToShow('2026-10', FIRST_REPORT, TODAY)).toBe('2026-11');
    expect(monthToShow('2027-05', FIRST_REPORT, TODAY)).toBe('2026-12');
  });
});

describe('monthBounds', () => {
  const bounds = monthBounds('2026-10-14', '2026-12-30');

  it('spans the months from the first report to today', () => {
    expect(bounds.firstMonth).toBe('2026-10');
    expect(bounds.currentMonth).toBe('2026-12');
    expect(bounds.isTracked('2026-09')).toBe(false);
    expect(bounds.isTracked('2026-10')).toBe(true);
    expect(bounds.isTracked('2026-12')).toBe(true);
    expect(bounds.isTracked('2027-01')).toBe(false);
  });

  it('says why a month outside them cannot be opened', () => {
    expect(bounds.nothingBefore).toBe('No reports before October 2026.');
    expect(bounds.nothingAfter).toBe('No reports after 30 Dec 2026.');
  });
});
