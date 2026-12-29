import { describe, expect, it } from 'vitest';
import { MIN_AWAKE_BEFORE_CRAWL_MS, SLEEP_GAP_MS } from '@/core/constants/limits';
import {
  awakeWindowAt,
  dueMoment,
  isAwakeLongEnough,
  isCrawlDue,
  localParts,
  momentOf,
  type AwakeWindow,
} from './index';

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
    sleepCutAt: null,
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

  it('gives the day its crawl again when the one it started was cut by sleep after the claim', () => {
    expect(
      isCrawlDue(
        {
          ...schedule,
          lastStartedAt: at('2026-12-19T08:00:00Z'),
          sleepCutAt: at('2026-12-19T13:00:00Z'),
        },
        at('2026-12-19T13:30:00Z'),
      ),
    ).toBe(true);
  });

  it('gives the day no second crawl when its run ended another way, or was cut by sleep before the last claim', () => {
    const claimed = at('2026-12-19T08:00:00Z');
    const claimedAgain = at('2026-12-19T13:05:00Z');
    const cut = at('2026-12-19T13:00:00Z');

    expect(
      isCrawlDue({ ...schedule, lastStartedAt: claimed, sleepCutAt: null }, claimedAgain),
    ).toBe(false);
    expect(
      isCrawlDue({ ...schedule, lastStartedAt: claimedAgain, sleepCutAt: cut }, claimedAgain),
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

describe('the awake window of the scheduler', () => {
  const FIRST_TICK = at('2026-12-19T09:17:56Z');
  const secondsLater = (moment: Date, seconds: number): Date =>
    new Date(moment.getTime() + seconds * 1000);

  it('begins at the first tick and lasts while each tick comes within SLEEP_GAP_MS of the one before', () => {
    const first = awakeWindowAt(null, FIRST_TICK);
    const second = awakeWindowAt(first, secondsLater(FIRST_TICK, 30));
    const third = awakeWindowAt(second, secondsLater(FIRST_TICK, 30 + SLEEP_GAP_MS / 1000));

    expect([first.wokeAt, second.wokeAt, third.wokeAt]).toEqual([
      FIRST_TICK,
      FIRST_TICK,
      FIRST_TICK,
    ]);
    expect(third.lastTickAt).toEqual(secondsLater(FIRST_TICK, 30 + SLEEP_GAP_MS / 1000));
  });

  it('begins again at the first tick after a longer step of the clock, as after a sleep', () => {
    const later = secondsLater(FIRST_TICK, 15 * 60);
    const afterSleep = awakeWindowAt(awakeWindowAt(null, FIRST_TICK), later);

    expect(afterSleep).toEqual({ lastTickAt: later, wokeAt: later });
  });

  it('is long enough only once MIN_AWAKE_BEFORE_CRAWL_MS went by since it began', () => {
    const justBefore = secondsLater(FIRST_TICK, MIN_AWAKE_BEFORE_CRAWL_MS / 1000 - 1);

    expect(isAwakeLongEnough(FIRST_TICK, FIRST_TICK)).toBe(false);
    expect(isAwakeLongEnough(FIRST_TICK, justBefore)).toBe(false);
    expect(isAwakeLongEnough(FIRST_TICK, secondsLater(justBefore, 1))).toBe(true);
  });

  it('never grows long on a Mac that only wakes for a moment every quarter of an hour', () => {
    let awake: AwakeWindow | null = null;
    const ticks = Array.from({ length: 48 }, (_, tick) => secondsLater(FIRST_TICK, tick * 15 * 60));

    for (const moment of ticks) {
      awake = awakeWindowAt(awake, moment);
      expect(isAwakeLongEnough(awake.wokeAt, moment)).toBe(false);
    }
  });
});
