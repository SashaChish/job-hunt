import type { Pool } from 'pg';
import { z } from 'zod';
import { DEFAULT_SCHEDULE_TIME } from '@/core/constants/schedule';
import type { ScheduleChange, ScheduleState } from '@/core/schemas/runSchema';
import { inTransaction, type Queryable } from '@/server/db/database';

/** The daily crawl of one person: whether it is on, at what local time, and when a scheduled crawl last started. */
export interface Schedule {
  readonly isEnabled: boolean;
  /** "HH:MM" in the time zone of the schedule. */
  readonly time: string;
  readonly timeZone: string;
  readonly lastStartedAt: Date | null;
  /** When the schedule was last switched on or off, or moved to another time; null before. */
  readonly changedAt: Date | null;
}

const scheduleRowSchema = z.object({
  is_enabled: z.boolean(),
  time: z.string(),
  time_zone: z.string(),
  last_started_at: z.date().nullable(),
  changed_at: z.date().nullable(),
});

const SCHEDULE_COLUMNS =
  "is_enabled, to_char(run_at, 'HH24:MI') as time, time_zone, last_started_at, changed_at";

const toSchedule = ({
  is_enabled,
  time,
  time_zone,
  last_started_at,
  changed_at,
}: z.infer<typeof scheduleRowSchema>): Schedule => ({
  isEnabled: is_enabled,
  time,
  timeZone: time_zone,
  lastStartedAt: last_started_at,
  changedAt: changed_at,
});

/** What the page shows and edits of a schedule: plain data, without the moments the scheduler keeps. */
export const toScheduleState = ({ isEnabled, time, timeZone }: Schedule): ScheduleState => ({
  isEnabled,
  time,
  timeZone,
});

const serverTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The schedule as it is stored. Before it was ever saved it is off, at the default time, in the zone of the server. */
export const readSchedule = async (db: Queryable, userId: string): Promise<Schedule> => {
  const { rows } = await db.query(`select ${SCHEDULE_COLUMNS} from schedules where user_id = $1`, [
    userId,
  ]);
  const stored = z.array(scheduleRowSchema).parse(rows)[0];
  return stored === undefined
    ? {
        isEnabled: false,
        time: DEFAULT_SCHEDULE_TIME,
        timeZone: serverTimeZone(),
        lastStartedAt: null,
        changedAt: null,
      }
    : toSchedule(stored);
};

/**
 * Switches the daily crawl on or off, or moves it to another time. The time is kept while the crawl is off. The moment
 * of a change is noted, so that the new time counts from then on; a save that changes nothing keeps the moment.
 */
export const saveSchedule = async (
  pool: Pool,
  userId: string,
  change: ScheduleChange,
  now: Date,
): Promise<Schedule> =>
  inTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `insert into schedules (user_id, is_enabled, run_at, time_zone, changed_at) values ($1, $2, $3::time, $4, $5)
       on conflict (user_id) do update set is_enabled = excluded.is_enabled, run_at = excluded.run_at,
         changed_at = case
           when schedules.is_enabled is distinct from excluded.is_enabled or schedules.run_at is distinct from excluded.run_at
           then excluded.changed_at else schedules.changed_at end
       returning ${SCHEDULE_COLUMNS}`,
      [userId, change.isEnabled, change.time, serverTimeZone(), now],
    );
    return toSchedule(scheduleRowSchema.parse(rows[0]));
  });

/** Claims the day for this instance with one statement, so that of two instances that tick at once only one changes a row. */
export const claimScheduledDay = async (
  pool: Pool,
  userId: string,
  due: Date,
  now: Date,
): Promise<boolean> => {
  const { rowCount } = await pool.query(
    'update schedules set last_started_at = $3 where user_id = $1 and is_enabled and (last_started_at is null or last_started_at < $2)',
    [userId, due, now],
  );
  return rowCount === 1;
};
