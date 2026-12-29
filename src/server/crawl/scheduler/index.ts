import type { Pool } from 'pg';
import {
  awakeWindowAt,
  dueMoment,
  isAwakeLongEnough,
  isCrawlDue,
  localParts,
  type AwakeWindow,
} from '@/core/domain/scheduleRule';
import { claimScheduledDay, readSchedule } from '@/server/db/schedules';
import { readSleepCutAt } from '@/server/db/runs';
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
 * The day stays claimed, so a start that fails is not tried again every 30 seconds; a run it opened
 * shows the reason.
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

export interface TickContext {
  readonly pool: Pool;
  readonly userId: string;
  readonly now: () => Date;
  readonly awakeSince: Date;
  readonly access: CrawlAccess;
  readonly start: (access: CrawlAccess) => Promise<StartRunResult>;
}

export const startDueCrawl = async ({
  pool,
  userId,
  now,
  awakeSince,
  access,
  start,
}: TickContext): Promise<TickOutcome> => {
  const moment = now();
  if (!isAwakeLongEnough(awakeSince, moment)) return { kind: 'not due' };
  const schedule = await readSchedule(pool, userId);
  const sleepCutAt = await readSleepCutAt(pool, userId, localParts(moment, schedule.timeZone).date);
  if (!isCrawlDue({ ...schedule, sleepCutAt }, moment)) return { kind: 'not due' };
  if (
    !(await claimScheduledDay(
      pool,
      userId,
      dueMoment(moment, schedule.time, schedule.timeZone),
      moment,
      sleepCutAt,
    ))
  )
    return { kind: 'claimed by another instance' };
  const started = await start(access);
  return started.kind === 'failed' ? started : { kind: started.kind };
};

declare global {
  var jobhuntScheduler: NodeJS.Timeout | undefined;
}

/** A reload of the dev server makes this module anew, so the timer is kept on globalThis. */
export const ensureScheduler = (
  pool: () => Pool,
  userId: () => string,
  access: () => CrawlAccess,
): void => {
  if (globalThis.jobhuntScheduler !== undefined) return;
  let awake: AwakeWindow | null = null;
  const tick = async (): Promise<void> => {
    try {
      const moment = new Date();
      awake = awakeWindowAt(awake, moment);
      const outcome = await startDueCrawl({
        pool: pool(),
        userId: userId(),
        now: () => moment,
        awakeSince: awake.wokeAt,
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
