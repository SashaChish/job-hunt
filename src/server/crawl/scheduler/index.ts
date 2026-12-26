import type { Pool } from 'pg';
import { dueMoment, isCrawlDue } from '@/core/domain/scheduleRule';
import { claimScheduledDay, readSchedule } from '@/server/db/schedules';
import { describeProblem } from '@/core/utils/errors';
import {
  defaultStartRunContext,
  startRun,
  type CrawlAccess,
  type StartRunResult,
} from '@/server/crawl/runStart';

const TICK_MS = 30_000;

export type TickOutcome =
  | { readonly kind: 'not due' | 'claimed by another instance' | 'started' | 'conflict' }
  | { readonly kind: 'failed'; readonly message: string };

/**
 * What the log says of a tick that was due and started nothing; null for one that started the crawl or was not due.
 * The day stays claimed, so a start that fails is not tried again every 30 seconds; a run it opened shows the reason.
 */
export const describeTickOutcome = (outcome: TickOutcome): string | null => {
  switch (outcome.kind) {
    case 'not due':
    case 'claimed by another instance':
    case 'started':
      return null;
    case 'conflict':
      return 'a run was already going on.';
    case 'failed':
      return outcome.message;
    default: {
      const unhandled: never = outcome;
      throw new Error(`Unknown tick: ${JSON.stringify(unhandled)}`);
    }
  }
};

/** What a tick works with. Every part can be replaced, so the tests use a database and a fake start. */
export interface TickContext {
  readonly pool: Pool;
  readonly userId: string;
  readonly now: () => Date;
  readonly access: CrawlAccess;
  readonly start: (access: CrawlAccess) => Promise<StartRunResult>;
}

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
  if (!isCrawlDue(schedule, moment)) return { kind: 'not due' };
  if (
    !(await claimScheduledDay(
      pool,
      userId,
      dueMoment(moment, schedule.time, schedule.timeZone),
      moment,
    ))
  )
    return { kind: 'claimed by another instance' };
  const started = await start(access);
  return started.kind === 'failed' ? started : { kind: started.kind };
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
      const outcome = await startDueCrawl({
        pool: pool(),
        userId: userId(),
        now: () => new Date(),
        access: access(),
        start: (crawl) => startRun(defaultStartRunContext(pool(), userId(), crawl)),
      });
      const problem = describeTickOutcome(outcome);
      if (problem !== null) console.error(`The scheduled crawl did not start: ${problem}`);
    } catch (error) {
      console.error(`The scheduled crawl could not be started: ${describeProblem(error)}`);
    }
  };
  // The timer is noted before the first tick: the tick asks for the pool, and asking for the pool starts the scheduler.
  globalThis.jobhuntScheduler = setInterval(() => void tick(), TICK_MS);
  void tick();
};
