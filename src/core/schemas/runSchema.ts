import { z } from 'zod';

/** How a run ended, as find_jobs.py records it. "running" is a run whose record is still open. */
export const RUN_OUTCOMES = ['running', 'ok', 'failed', 'interrupted'] as const;
export type RunOutcome = (typeof RUN_OUTCOMES)[number];

/** What the page shows of the latest run; "none" until the first run has been recorded. */
export const RUN_STATES = ['none', ...RUN_OUTCOMES] as const;
export type RunState = (typeof RUN_STATES)[number];

const timeStamp = z.iso.datetime({ offset: true });

/**
 * One run as find_jobs.py records it in state/runs.json. ended_at stays empty while the run is open, and for a run
 * that was stopped before it could close its record.
 */
export const runRecordSchema = z.object({
  started_at: timeStamp,
  pid: z.number().int().positive(),
  ended_at: z.union([z.literal(''), timeStamp]),
  outcome: z.enum(RUN_OUTCOMES),
  detail: z.string(),
});
export type RunRecord = z.infer<typeof runRecordSchema>;

export const scriptRunsSchema = z.array(runRecordSchema);

/**
 * The answer of GET /api/run-status. `runs` holds the latest records, newest first. `now` is the server's time, so an
 * elapsed time renders the same on the server and in the browser.
 */
export const runStatusSchema = z.object({
  runs: z.array(runRecordSchema),
  state: z.enum(RUN_STATES),
  problem: z.string().nullable(),
  now: timeStamp,
});
export type RunStatus = z.infer<typeof runStatusSchema>;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const scheduleStateSchema = z.object({
  isEnabled: z.boolean(),
  /** "HH:MM", the local time of the daily run; kept while the schedule is off. */
  time: z.string().regex(TIME_PATTERN),
  /** False when the schedule is switched on but macOS is not running the job. */
  isLoaded: z.boolean(),
  /** Null unless something keeps the schedule from running as set. */
  problem: z.string().nullable(),
});
export type ScheduleState = z.infer<typeof scheduleStateSchema>;

export const scheduleChangeSchema = z.object({
  isEnabled: z.boolean(),
  time: z.string().regex(TIME_PATTERN, 'Enter the time as HH:MM.'),
});
export type ScheduleChange = z.infer<typeof scheduleChangeSchema>;
