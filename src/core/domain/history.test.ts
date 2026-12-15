import { describe, expect, it } from 'vitest';
import { makeDay } from '@/core/schemas/dayFixture';
import { buildHistory } from './history';

describe('buildHistory', () => {
  it('starts at the oldest report, PDF-only days included', () => {
    const history = buildHistory([makeDay({ date: '2026-12-16' })], ['2026-12-14'], '2026-12-17');

    expect(history.dates).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
    expect(history.days.map((day) => day.date)).toEqual(['2026-12-16']);
  });

  it('returns null for a measure on a day without a run', () => {
    const history = buildHistory([makeDay({ date: '2026-12-16' })], [], '2026-12-17');

    expect(history.valueOn(history.dates, ({ rejected }) => rejected)).toEqual([1, null]);
  });

  it('orders days newest first', () => {
    const history = buildHistory([makeDay({ date: '2026-12-15' }), makeDay({ date: '2026-12-16' })], [], '2026-12-16');

    expect(history.days.map((day) => day.date)).toEqual(['2026-12-16', '2026-12-15']);
  });

  it('has no dates before the first report', () => {
    const history = buildHistory([], [], '2026-12-17');

    expect(history.dates).toEqual([]);
    expect(history.days).toEqual([]);
  });
});
