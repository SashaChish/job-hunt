import { z } from 'zod';

/** How a run ended, as find_jobs.py records it. */
export const RUN_OUTCOMES = ['running', 'ok', 'failed', 'interrupted'] as const;
export type RunOutcome = (typeof RUN_OUTCOMES)[number];

export const RUN_STATES = ['none', ...RUN_OUTCOMES] as const;
export type RunState = (typeof RUN_STATES)[number];

const timeStamp = z.iso.datetime({ offset: true });

export const runRecordSchema = z.object({
  started_at: timeStamp,
  pid: z.number().int().positive(),
  ended_at: z.union([z.literal(''), timeStamp]),
  outcome: z.enum(RUN_OUTCOMES),
  detail: z.string(),
});
export type RunRecord = z.infer<typeof runRecordSchema>;

/**
 * `now` is the server's time, so an elapsed time renders the same on the server and in the browser.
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
