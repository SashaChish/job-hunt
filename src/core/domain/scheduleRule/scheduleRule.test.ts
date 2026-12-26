import { describe, expect, it } from 'vitest';
import { dueMoment, isCrawlDue, localParts, momentOf } from './index';

const ZONE = 'Europe/Warsaw';
const at = (iso: string): Date => new Date(iso);

describe('localParts', () => {
  it('gives the day and the clock time of a moment in a time zone', () => {
    expect(localParts(at('2026-12-19T08:05:00Z'), ZONE)).toEqual({
      date: '2026-12-19',
      time: '09:05',
    });
    expect(localParts(at('2026-12-18T23:30:00Z'), ZONE)).toEqual({
      date: '2026-12-19',
      time: '00:30',
    });
    expect(localParts(at('2026-12-19T08:05:00Z'), 'UTC')).toEqual({
      date: '2026-12-19',
      time: '08:05',
    });
  });
});

describe('momentOf', () => {
  it('is the moment at which a day reaches a clock time, in winter and in summer time', () => {
    expect(momentOf('2026-12-19', '09:00', ZONE).toISOString()).toBe('2026-12-19T08:00:00.000Z');
    expect(momentOf('2026-07-01', '09:00', ZONE).toISOString()).toBe('2026-07-01T07:00:00.000Z');
    expect(momentOf('2026-12-19', '09:00', 'UTC').toISOString()).toBe('2026-12-19T09:00:00.000Z');
  });
});

describe('isCrawlDue', () => {
  const schedule = {
    isEnabled: true,
    time: '09:00',
    timeZone: ZONE,
    lastStartedAt: null,
    changedAt: null,
  };

  it('waits for the next day when the schedule was switched on or moved after its time today', () => {
    const switchedOnLate = { ...schedule, changedAt: at('2026-12-19T09:30:00Z') };

    expect(isCrawlDue(switchedOnLate, at('2026-12-19T10:00:00Z'))).toBe(false);
    expect(isCrawlDue(switchedOnLate, at('2026-12-20T08:00:00Z'))).toBe(true);
    expect(
      isCrawlDue(
        { ...schedule, changedAt: at('2026-12-19T07:30:00Z') },
        at('2026-12-19T08:00:00Z'),
      ),
    ).toBe(true);
  });

  it('starts a crawl the dashboard missed by being off, when the schedule was not changed since', () => {
    expect(
      isCrawlDue(
        { ...schedule, changedAt: at('2026-12-18T12:00:00Z') },
        at('2026-12-19T11:00:00Z'),
      ),
    ).toBe(true);
  });

  it('is false while the schedule is off, and before the time of the day', () => {
    expect(isCrawlDue({ ...schedule, isEnabled: false }, at('2026-12-19T10:00:00Z'))).toBe(false);
    expect(isCrawlDue(schedule, at('2026-12-19T07:59:00Z'))).toBe(false);
  });

  it('is true from the time of the day on, until a crawl has started', () => {
    expect(isCrawlDue(schedule, at('2026-12-19T08:00:00Z'))).toBe(true);
    expect(isCrawlDue(schedule, at('2026-12-19T20:00:00Z'))).toBe(true);
  });

  it('is false once a crawl has started since the time of the day', () => {
    expect(
      isCrawlDue(
        { ...schedule, lastStartedAt: at('2026-12-19T08:00:00Z') },
        at('2026-12-19T08:30:00Z'),
      ),
    ).toBe(false);
  });

  it('is true again the next day, and when the last crawl was earlier today, before the time', () => {
    expect(
      isCrawlDue(
        { ...schedule, lastStartedAt: at('2026-12-19T08:00:00Z') },
        at('2026-12-20T08:00:00Z'),
      ),
    ).toBe(true);
    expect(
      isCrawlDue(
        { ...schedule, lastStartedAt: at('2026-12-19T06:00:00Z') },
        at('2026-12-19T08:00:00Z'),
      ),
    ).toBe(true);
  });

  it('follows the time zone of the schedule', () => {
    expect(isCrawlDue({ ...schedule, timeZone: 'UTC' }, at('2026-12-19T08:00:00Z'))).toBe(false);
    expect(isCrawlDue({ ...schedule, timeZone: 'UTC' }, at('2026-12-19T09:00:00Z'))).toBe(true);
  });

  it('gives the moment the day is due', () => {
    expect(dueMoment(at('2026-12-19T12:34:00Z'), '09:00', ZONE).toISOString()).toBe(
      '2026-12-19T08:00:00.000Z',
    );
    expect(dueMoment(at('2026-12-18T23:30:00Z'), '09:00', ZONE).toISOString()).toBe(
      '2026-12-19T08:00:00.000Z',
    );
  });
});
