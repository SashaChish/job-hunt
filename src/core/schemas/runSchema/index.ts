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

const CLOCK_TIME = z.iso.time({ precision: -1, error: 'Enter the time as HH:MM.' });

export const scheduleStateSchema = z.object({
  isEnabled: z.boolean(),
  /** "HH:MM", the local time of the daily run; kept while the schedule is off. */
  time: z.iso.time({ precision: -1 }),
  /** The IANA zone the time is in, shown next to it: "Europe/Warsaw". */
  timeZone: z.string().min(1),
});
export type ScheduleState = z.infer<typeof scheduleStateSchema>;

export const scheduleChangeSchema = z.object({
  isEnabled: z.boolean(),
  time: CLOCK_TIME,
});
export type ScheduleChange = z.infer<typeof scheduleChangeSchema>;
