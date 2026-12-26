import { describe, expect, it } from 'vitest';
import { makeApplication } from '@/test/dayFixture';
import { formatTimeInStatus, isWaitingTooLong, statusSince } from './index';

const NOW = new Date('2026-12-15T12:00:00');
const DAYS_AGO = (days: number): string =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe('statusSince', () => {
  it('falls back to the last change on entries written before statuses were dated', () => {
    expect(statusSince(makeApplication({ since: '2026-12-01T09:00:00.000Z' }))).toBe(
      '2026-12-01T09:00:00.000Z',
    );
    expect(statusSince({ status: 'saved', note: '', updated: '2026-12-02T09:00:00.000Z' })).toBe(
      '2026-12-02T09:00:00.000Z',
    );
  });
});

describe('isWaitingTooLong', () => {
  it('flags a role that has waited seven days or more in a waiting status', () => {
    expect(isWaitingTooLong(makeApplication({ status: 'applied', since: DAYS_AGO(7) }), NOW)).toBe(
      true,
    );
    expect(isWaitingTooLong(makeApplication({ status: 'saved', since: DAYS_AGO(30) }), NOW)).toBe(
      true,
    );
    expect(isWaitingTooLong(makeApplication({ status: 'applied', since: DAYS_AGO(6) }), NOW)).toBe(
      false,
    );
  });

  it('never flags an offer or a closed role', () => {
    expect(isWaitingTooLong(makeApplication({ status: 'offer', since: DAYS_AGO(20) }), NOW)).toBe(
      false,
    );
    expect(
      isWaitingTooLong(makeApplication({ status: 'rejected', since: DAYS_AGO(20) }), NOW),
    ).toBe(false);
    expect(
      isWaitingTooLong(makeApplication({ status: 'not-interested', since: DAYS_AGO(20) }), NOW),
    ).toBe(false);
  });
});

describe('a note kept without a status', () => {
  it('is never flagged', () => {
    expect(
      isWaitingTooLong({ status: null, note: 'call on Friday', updated: DAYS_AGO(20) }, NOW),
    ).toBe(false);
  });
});

describe('formatTimeInStatus', () => {
  it('names the status and how long it has been set', () => {
    expect(
      formatTimeInStatus(makeApplication({ status: 'applied', since: DAYS_AGO(10) }), NOW),
    ).toBe('Applied 10 days ago');
    expect(formatTimeInStatus(makeApplication({ status: 'reply', since: DAYS_AGO(1) }), NOW)).toBe(
      'Reply yesterday',
    );
  });

  it('counts calendar days, so a status set late last night was set yesterday', () => {
    const lateLastNight = new Date('2026-12-14T23:00:00').toISOString();
    const thisMorning = new Date('2026-12-15T09:00:00');

    expect(
      formatTimeInStatus(makeApplication({ status: 'applied', since: lateLastNight }), thisMorning),
    ).toBe('Applied yesterday');
  });
});
