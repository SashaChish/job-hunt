import { describe, expect, it } from 'vitest';
import { makeDay } from '@/test/dayFixture';
import { buildHistory } from './history';

const rejectedCounts = new Map([['2026-12-16', new Map([['Ashby', 1]])]]);

describe('buildHistory', () => {
  it('starts at the oldest report', () => {
    const history = buildHistory([makeDay({ date: '2026-12-16' })], rejectedCounts, '2026-12-17');

    expect(history.dates).toEqual(['2026-12-16', '2026-12-17']);
    expect(history.days.map((day) => day.date)).toEqual(['2026-12-16']);
  });

  it('returns null for a measure on a day without a run', () => {
    const history = buildHistory([makeDay({ date: '2026-12-16' })], rejectedCounts, '2026-12-17');

    expect(history.valueOn(history.dates, ({ rejected }) => rejected)).toEqual([1, null]);
  });

  it('orders days newest first', () => {
    const history = buildHistory(
      [makeDay({ date: '2026-12-15' }), makeDay({ date: '2026-12-16' })],
      rejectedCounts,
      '2026-12-16',
    );

    expect(history.days.map((day) => day.date)).toEqual(['2026-12-16', '2026-12-15']);
  });

  it('has no dates before the first report', () => {
    const history = buildHistory([], rejectedCounts, '2026-12-17');

    expect(history.dates).toEqual([]);
    expect(history.days).toEqual([]);
  });
});
