import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { MIN_AWAKE_BEFORE_CRAWL_MS } from '@/core/constants/limits';
import { localParts, momentOf } from '@/core/domain/scheduleRule';
import { saveSchedule } from '@/server/db/schedules';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { describeTickOutcome, ensureScheduler, startDueCrawl, type TickContext } from './index';
import type { StartRunResult } from '@/server/crawl/runStart';

const database = ownTestDatabase();

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const ACCESS = { server: 'http://localhost:4321', token: 's3cret' };
const clockAt = (time: string): (() => Date) => {
  const now = new Date();
  return () => momentOf(localParts(now, ZONE).date, time, ZONE);
};

const tickWith = async (
  time: string,
  start: TickContext['start'],
  awakeFor = 60 * 60_000,
): Promise<string> => {
  const moment = clockAt(time)();
  return (
    await startDueCrawl({
      pool: database.pool,
      userId: OWNER_ID,
      now: () => moment,
      awakeSince: new Date(moment.getTime() - awakeFor),
      access: ACCESS,
      start,
    })
  ).kind;
};

const storeRun = async ({
  startedAt,
  endedAt,
  outcome,
  slept = false,
}: {
  startedAt: Date;
  endedAt: Date;
  outcome: string;
  slept?: boolean;
}): Promise<void> => {
  await database.pool.query(
    'insert into runs (user_id, day, started_at, ended_at, pid, outcome, detail, slept) values ($1, $2::date, $3, $4, 4242, $5, $6, $7)',
    [OWNER_ID, localParts(startedAt, ZONE).date, startedAt, endedAt, outcome, '', slept],
  );
};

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

  it('waits until the Mac has been awake for a few minutes, as it never is in a background wake', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );
    const { start, count } = startedStarts();

    expect(await tickWith('09:18', start, 0)).toBe('not due');
    expect(await tickWith('09:19', start, MIN_AWAKE_BEFORE_CRAWL_MS - 1000)).toBe('not due');
    expect(count()).toBe(0);
    expect(await tickWith('09:20', start)).toBe('started');
    expect(count()).toBe(1);
  });

  it('gives the day its crawl again once the run it started was cut by sleep, and once only', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );
    const { start, count } = startedStarts();
    expect(await tickWith('09:00', start)).toBe('started');
    await storeRun({
      startedAt: clockAt('09:00')(),
      endedAt: clockAt('14:00')(),
      outcome: 'interrupted',
      slept: true,
    });

    expect(await tickWith('14:10', start)).toBe('started');
    expect(await tickWith('14:40', start)).toBe('not due');
    expect(count()).toBe(2);
  });

  it('gives the day no second crawl when a run came after the one cut by sleep', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );
    const { start, count } = startedStarts();
    expect(await tickWith('09:00', start)).toBe('started');
    await storeRun({
      startedAt: clockAt('09:00')(),
      endedAt: clockAt('14:00')(),
      outcome: 'interrupted',
      slept: true,
    });
    await storeRun({ startedAt: clockAt('14:02')(), endedAt: clockAt('14:07')(), outcome: 'ok' });

    expect(await tickWith('14:10', start)).toBe('not due');
    expect(count()).toBe(1);
  });

  it('gives the day no second crawl when its run did not finish for another reason', async () => {
    await emptyTables(database.pool);
    await saveSchedule(
      database.pool,
      OWNER_ID,
      { isEnabled: true, time: '09:00' },
      clockAt('08:00')(),
    );
    const { start, count } = startedStarts();
    expect(await tickWith('09:00', start)).toBe('started');
    await storeRun({
      startedAt: clockAt('09:00')(),
      endedAt: clockAt('09:02')(),
      outcome: 'interrupted',
    });

    expect(await tickWith('09:10', start)).toBe('not due');
    expect(count()).toBe(1);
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
  it('starts one scheduler for a making of the module, however often it is asked', async () => {
    await emptyTables(database.pool);
    globalThis.jobhuntScheduler = undefined;
    globalThis.jobhuntAwake = undefined;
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
    globalThis.jobhuntAwake = undefined;
  });

  it('arms the timer anew when the module is made again, and stops the one of before', async () => {
    await emptyTables(database.pool);
    globalThis.jobhuntScheduler = undefined;
    globalThis.jobhuntAwake = undefined;
    vi.useFakeTimers();
    const ticks = { first: 0, remade: 0 };
    const counted = (making: 'first' | 'remade') => (): TickContext['access'] => {
      ticks[making] += 1;
      return ACCESS;
    };
    const pool = (): Pool => database.pool;

    try {
      vi.resetModules();
      const first = await import('./index');
      first.ensureScheduler(pool, () => OWNER_ID, counted('first'));
      vi.advanceTimersToNextTimer();

      vi.resetModules();
      const remade = await import('./index');
      remade.ensureScheduler(pool, () => OWNER_ID, counted('remade'));
      for (let tick = 0; tick < 3; tick += 1) vi.advanceTimersToNextTimer();

      expect(ticks).toEqual({ first: 2, remade: 4 });
    } finally {
      clearInterval(globalThis.jobhuntScheduler);
      globalThis.jobhuntScheduler = undefined;
      globalThis.jobhuntAwake = undefined;
      vi.useRealTimers();
    }
  });
});
