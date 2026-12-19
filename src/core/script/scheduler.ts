import type { Pool } from 'pg';
import { dueMoment, isCrawlDue } from '@/core/domain/scheduleRule';
import { readSchedule } from '@/core/store/schedules';
import { describeProblem } from '@/core/utils/errors';
import {
  defaultStartRunContext,
  startRun,
  type CrawlAccess,
  type StartRunResult,
} from './runStart';

const TICK_MS = 30_000;

export type TickOutcome =
  'not due' | 'claimed by another instance' | 'started' | 'conflict' | 'failed';

/** What a tick works with. Every part can be replaced, so the tests use a database and a fake start. */
export interface TickContext {
  readonly pool: Pool;
  readonly userId: string;
  readonly now: () => Date;
  readonly access: CrawlAccess;
  readonly start: (access: CrawlAccess) => Promise<StartRunResult>;
}

/** Claims the day for this instance with one statement, so that of two instances that tick at once only one changes a row. */
const claimDay = async (pool: Pool, userId: string, due: Date, now: Date): Promise<boolean> => {
  const { rowCount } = await pool.query(
    'update schedules set last_started_at = $3 where user_id = $1 and is_enabled and (last_started_at is null or last_started_at < $2)',
    [userId, due, now],
  );
  return rowCount === 1;
};

/** Starts the crawl of the day when it is due. A tick that finds the day claimed by another instance starts nothing. */
export const startDueCrawl = async ({
  pool,
  userId,
  now,
  access,
  start,
}: TickContext): Promise<TickOutcome> => {
  const schedule = await readSchedule(pool, userId);
  const moment = now();
  if (!isCrawlDue(schedule, moment)) return 'not due';
  if (!(await claimDay(pool, userId, dueMoment(moment, schedule.time, schedule.timeZone), moment)))
    return 'claimed by another instance';
  return (await start(access)).kind;
};

declare global {
  var jobhuntScheduler: NodeJS.Timeout | undefined;
}

/**
 * Starts the scheduler of this process when it is not running: a check at once, then every 30 seconds. It begins
 * with the first request. A reload of the dev server makes this module anew, so the timer is kept on globalThis.
 */
export const ensureScheduler = (
  pool: () => Pool,
  userId: () => string,
  access: () => CrawlAccess,
): void => {
  if (globalThis.jobhuntScheduler !== undefined) return;
  const tick = async (): Promise<void> => {
    try {
      await startDueCrawl({
        pool: pool(),
        userId: userId(),
        now: () => new Date(),
        access: access(),
        start: (crawl) => startRun(defaultStartRunContext(pool(), userId(), crawl)),
      });
    } catch (error) {
      console.error(`The scheduled crawl could not be started: ${describeProblem(error)}`);
    }
  };
  // The timer is noted before the first tick: the tick asks for the pool, and asking for the pool starts the scheduler.
  globalThis.jobhuntScheduler = setInterval(() => void tick(), TICK_MS);
  void tick();
};
