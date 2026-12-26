import type { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { localParts, momentOf } from '@/core/domain/scheduleRule';
import { saveSchedule } from '@/server/db/schedules';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { describeTickOutcome, ensureScheduler, startDueCrawl, type TickContext } from './index';
import type { StartRunResult } from '@/server/crawl/runStart';

const database = ownTestDatabase();

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const ACCESS = { server: 'http://localhost:4321', token: 's3cret' };
/** A clock that stands still at a local time of today. */
const clockAt = (time: string): (() => Date) => {
  const now = new Date();
  return () => momentOf(localParts(now, ZONE).date, time, ZONE);
};

const tickWith = async (time: string, start: TickContext['start']): Promise<string> =>
  (
    await startDueCrawl({
      pool: database.pool,
      userId: OWNER_ID,
      now: clockAt(time),
      access: ACCESS,
      start,
    })
  ).kind;

const startedStarts = (): { start: TickContext['start']; count: () => number } => {
  let count = 0;
  const start: TickContext['start'] = async (access): Promise<StartRunResult> => {
    count += 1;
    return access === ACCESS
      ? { kind: 'started', status: { runs: [], state: 'running', problem: null, now: '' } }
      : { kind: 'failed', message: 'no access' };
  };
  return { start, count: () => count };
};

describe('startDueCrawl', () => {
  it('starts nothing while the schedule is off', async () => {
    await emptyTables(database.pool);
    const { start, count } = startedStarts();

    expect(await tickWith('10:00', start)).toBe('not due');
    expect(count()).toBe(0);
  });

  it('starts nothing before the time of the day', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );
    const { start, count } = startedStarts();

    expect(await tickWith('08:59', start)).toBe('not due');
    expect(count()).toBe(0);
  });

  it('starts the crawl once the time of the day has come, and remembers the start', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );
    const { start, count } = startedStarts();

    expect(await tickWith('10:00', start)).toBe('started');
    expect(count()).toBe(1);
    expect(await tickWith('15:00', start)).toBe('not due');
    expect(count()).toBe(1);
  });

  it('starts nothing today when the schedule was switched on after its time', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('09:30')(),
    );
    const { start, count } = startedStarts();

    expect(await tickWith('10:00', start)).toBe('not due');
    expect(count()).toBe(0);
  });

  it('lets one crawl start when several ticks race for the same day', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );
    const { start, count } = startedStarts();

    const outcomes = await Promise.all([
      tickWith('09:00', start),
      tickWith('09:00', start),
      tickWith('09:00', start),
      tickWith('09:00', start),
    ]);

    expect(outcomes.filter((outcome) => outcome === 'started')).toHaveLength(1);
    expect(count()).toBe(1);
  });

  it('reports a crawl that could not be started', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );

    const failed: TickContext['start'] = async (): Promise<StartRunResult> => ({
      kind: 'failed',
      message: 'no python3',
    });
    const started: TickContext['start'] = async (): Promise<StartRunResult> => ({
      kind: 'started',
      status: { runs: [], state: 'running', problem: null, now: '' },
    });

    expect(await tickWith('10:00', failed)).toBe('failed');
    expect(await tickWith('10:30', started)).toBe('not due');
  });
});

describe('describeTickOutcome', () => {
  it('says why a due crawl did not start, and nothing for a tick that started one or was not due', () => {
    expect(
      describeTickOutcome({ kind: 'failed', message: 'The script ended at once: no python3.' }),
    ).toBe('The script ended at once: no python3.');
    expect(describeTickOutcome({ kind: 'conflict' })).toBe('a run was already going on.');
    expect(describeTickOutcome({ kind: 'started' })).toBeNull();
    expect(describeTickOutcome({ kind: 'not due' })).toBeNull();
  });
});

describe('ensureScheduler', () => {
  it('starts one scheduler for a process, however often it is asked', async () => {
    await emptyTables(database.pool);
    globalThis.jobhuntScheduler = undefined;
    let ticks = 0;
    const access = (): TickContext['access'] => {
      ticks += 1;
      return ACCESS;
    };
    // Asking for the pool starts the scheduler, as appDatabase does: the first tick asks for the pool while it runs.
    const pool = (): Pool => {
      ensureScheduler(pool, () => OWNER_ID, access);
      return database.pool;
    };

    ensureScheduler(pool, () => OWNER_ID, access);
    const timer = globalThis.jobhuntScheduler;
    ensureScheduler(pool, () => OWNER_ID, access);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(timer).toBeDefined();
    expect(globalThis.jobhuntScheduler).toBe(timer);
    expect(ticks).toBe(1);
    clearInterval(timer);
    globalThis.jobhuntScheduler = undefined;
  });
});
