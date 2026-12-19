import { z } from 'zod';
import { MIN_REJECTED_SEARCH_LENGTH, REJECTED_SEARCH_LIMIT } from '@/core/constants/limits';
import { foldDay, type RunOfADay } from '@/core/domain/dayReport';
import type { RejectedCounts } from '@/core/domain/summaries';
import {
  dayHeadSchema,
  daySchema,
  matchSchema,
  rejectedSchema,
  type Day,
  type DayHead,
} from '@/core/schemas/daySchema';
import { droppedSearchSchema, type DroppedSearch } from '@/core/schemas/droppedSearchSchema';
import { describeProblem } from '@/core/utils/errors';
import type { Queryable } from './database';

export interface UnreadableDay {
  date: string;
  problem: string;
}

/** A day as it was read: its report, or why the report is not in the expected shape. */
export type TrackedDay<Report = Day> =
  { date: string; day: Report; problem: null } | { date: string; day: null; problem: string };

export interface DayHeads {
  /** The days whose report could be read, newest first, without their filtered-out roles. */
  days: DayHead[];
  unreadableDays: UnreadableDay[];
}

export interface AdjacentDates {
  /** The nearest earlier date with a run that ended well; null when there is none. */
  older: string | null;
  /** The nearest later date with a run that ended well; null when there is none. */
  newer: string | null;
}

const boardSchema = z.object({
  name: z.string(),
  listings: z.number().int(),
  fresh: z.number().int(),
  notes: z.array(z.string()),
});
const unreadSchema = z.object({ board: z.string(), reason: z.string() });
const headPartsSchema = z.object({
  boards: z.array(boardSchema),
  unread: z.array(unreadSchema),
  matches: z.array(matchSchema),
});
const partsSchema = headPartsSchema.extend({ rejected: z.array(rejectedSchema) });
type Parts = z.infer<typeof partsSchema>;

/**
 * A run as a row holds it: the times are Dates, and ended_at is null while the run is open. What it reported comes in
 * columns of JSON lists, checked only when its day is folded, so that a malformed list fails its own day alone.
 */
const runRowSchema = z
  .object({
    id: z.number().int(),
    day: z.string(),
    started_at: z.date(),
    ended_at: z.date().nullable(),
    is_first_run: z.boolean(),
    checked: z.number().int(),
    other_titles: z.number().int(),
  })
  .loose();
type RunRow = z.infer<typeof runRowSchema>;

/** A run and what it reported but its filtered-out roles, each part one JSON list in the order of the report. */
const RUN_HEAD_COLUMNS = `r.id::int as id, r.day::text as day, r.started_at, r.ended_at, r.is_first_run, r.checked, r.other_titles,
  coalesce((select jsonb_agg(to_jsonb(b) - 'run_id' order by b.name) from run_boards b where b.run_id = r.id), '[]') as boards,
  coalesce((select jsonb_agg(to_jsonb(u) - 'run_id' order by u.board) from run_unread u where u.run_id = r.id), '[]') as unread,
  coalesce((select jsonb_agg(m.entry order by m.position) from matches m where m.run_id = r.id), '[]') as matches`;
const RUN_COLUMNS = `${RUN_HEAD_COLUMNS},
  coalesce((select jsonb_agg(x.entry order by x.position) from rejections x where x.run_id = r.id), '[]') as rejected`;
const GOOD_RUNS = "from runs r where r.user_id = $1 and r.outcome = 'ok'";
/** The newest date first, and the runs of a date in the order they started, which is the order foldDay() needs. */
const NEWEST_DATE_FIRST = 'order by r.day desc, r.started_at, r.id';

const toRunOfADay = (
  { id, started_at, ended_at, is_first_run, checked, other_titles }: RunRow,
  parts: Parts,
): RunOfADay => ({
  id,
  startedAt: started_at,
  endedAt: ended_at,
  isFirstRun: is_first_run,
  checked,
  otherTitles: other_titles,
  ...parts,
});

const foldHead = (date: string, runs: readonly RunRow[]): DayHead =>
  dayHeadSchema.parse(
    foldDay(
      date,
      runs.map((run) => toRunOfADay(run, { ...headPartsSchema.parse(run), rejected: [] })),
    ),
  );

const foldWholeDay = (date: string, runs: readonly RunRow[]): Day =>
  daySchema.parse(
    foldDay(
      date,
      runs.map((run) => toRunOfADay(run, partsSchema.parse(run))),
    ),
  );

const track = <Report>(date: string, readReport: () => Report): TrackedDay<Report> => {
  try {
    return { date, day: readReport(), problem: null };
  } catch (error) {
    return { date, day: null, problem: `not in the expected shape (${describeProblem(error)})` };
  }
};

/** The runs grouped by their date, in the order the rows came. */
const runsByDate = (rows: unknown[]): Map<string, RunRow[]> =>
  Map.groupBy(z.array(runRowSchema).parse(rows), ({ day }) => day);

/** Whether the text names a day of the calendar as YYYY-MM-DD; PostgreSQL refuses any other text as a date. */
const isCalendarDate = (text: string): boolean => {
  const moment = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().slice(0, 10) === text;
};

/**
 * Every day of one person, newest first, folded from the runs of that day that ended well, without the roles it
 * filtered out: what the pages that list roles and count days need. A day whose runs, boards or matches are not in
 * the expected shape is named in unreadableDays instead.
 */
export const loadDayHeads = async (db: Queryable, userId: string): Promise<DayHeads> => {
  const { rows } = await db.query(`select ${RUN_HEAD_COLUMNS} ${GOOD_RUNS} ${NEWEST_DATE_FIRST}`, [
    userId,
  ]);
  const tracked = [...runsByDate(rows)].map(([date, runs]) =>
    track(date, () => foldHead(date, runs)),
  );
  return {
    days: tracked.flatMap(({ day }) => (day === null ? [] : [day])),
    unreadableDays: tracked.flatMap(({ date, problem }) =>
      problem === null ? [] : [{ date, problem }],
    ),
  };
};

/** Every day of one person with everything it reported, newest first. */
export const loadDays = async (db: Queryable, userId: string): Promise<TrackedDay[]> => {
  const { rows } = await db.query(`select ${RUN_COLUMNS} ${GOOD_RUNS} ${NEWEST_DATE_FIRST}`, [
    userId,
  ]);
  return [...runsByDate(rows)].map(([date, runs]) => track(date, () => foldWholeDay(date, runs)));
};

/** One day with everything it reported, or why it could not be read; null when no run of that date ended well. */
export const loadDay = async (
  db: Queryable,
  userId: string,
  date: string,
): Promise<TrackedDay | null> => {
  if (!isCalendarDate(date)) return null;
  const { rows } = await db.query(
    `select ${RUN_COLUMNS} ${GOOD_RUNS} and r.day = $2::date order by r.started_at, r.id`,
    [userId, date],
  );
  const runs = z.array(runRowSchema).parse(rows);
  return runs.length === 0 ? null : track(date, () => foldWholeDay(date, runs));
};

const nearestDateSchema = z.object({ day: z.string().nullable() });

/** The dates before and after `date` that have a run that ended well, a valid date that loadDay() found. */
export const adjacentDates = async (
  db: Queryable,
  userId: string,
  date: string,
): Promise<AdjacentDates> => {
  const nearest = async (sql: string): Promise<string | null> => {
    const { rows } = await db.query(sql, [userId, date]);
    return nearestDateSchema.parse(rows[0]).day;
  };
  const [older, newer] = await Promise.all([
    nearest(
      "select max(day)::text as day from runs where user_id = $1 and outcome = 'ok' and day < $2::date",
    ),
    nearest(
      "select min(day)::text as day from runs where user_id = $1 and outcome = 'ok' and day > $2::date",
    ),
  ]);
  return { older, newer };
};

const rejectedCountSchema = z.object({
  day: z.string(),
  board: z.string(),
  count: z.number().int(),
});

/**
 * How many roles each board filtered out on each day of the runs that ended well. A role counts once per day for
 * each reason, as foldDay() keeps it: the distinct board, title, company and reason. An entry without a board is
 * left out.
 */
export const countRejectedByDayAndBoard = async (
  db: Queryable,
  userId: string,
): Promise<RejectedCounts> => {
  const { rows } = await db.query(
    `select r.day::text as day, x.entry ->> 'source' as board,
       count(distinct (x.entry ->> 'title', x.entry ->> 'company', x.entry ->> 'reason'))::int as count
     from rejections x join runs r on r.id = x.run_id
     where r.user_id = $1 and r.outcome = 'ok' and x.entry ->> 'source' is not null
     group by r.day, x.entry ->> 'source'`,
    [userId],
  );
  const countsByDay = Map.groupBy(z.array(rejectedCountSchema).parse(rows), ({ day }) => day);
  return new Map(
    [...countsByDay].map(([day, counts]) => [
      day,
      new Map(counts.map(({ board, count }) => [board, count])),
    ]),
  );
};

/** What ILIKE reads as a wildcard or an escape. */
const LIKE_SPECIAL_CHARACTERS = /[\\%_]/g;

/** A pattern of ILIKE that finds the word anywhere in the text, read letter for letter. */
const containsPattern = (word: string): string =>
  `%${word.replace(LIKE_SPECIAL_CHARACTERS, '\\$&')}%`;

/**
 * Every word must occur in the title or the company, as matchesQuery() has it. A role filtered out again on the same
 * day for the same reason is one row, the first of the day, as foldDay() keeps it; the rows of a day come in the
 * order of its report. The count is taken before the limit.
 */
const SEARCH_REJECTIONS_SQL = `
  with found as (
    select distinct on (r.day, x.entry ->> 'source', x.entry ->> 'title', x.entry ->> 'company', x.entry ->> 'reason')
      x.id::text as id, r.day::text as date, x.entry ->> 'title' as title, x.entry ->> 'company' as company,
      x.entry ->> 'reason' as reason, x.entry ->> 'url' as url, r.started_at, r.id as run_id, x.position
    from rejections x join runs r on r.id = x.run_id
    where r.user_id = $1 and r.outcome = 'ok'
      and ((x.entry ->> 'title') || ' ' || (x.entry ->> 'company')) ilike all ($2::text[])
    order by r.day, x.entry ->> 'source', x.entry ->> 'title', x.entry ->> 'company', x.entry ->> 'reason',
      r.started_at, r.id, x.position
  )
  select id, date, title, company, reason, url, (count(*) over ())::int as total_count
  from found
  order by date desc, started_at, run_id, position
  limit $3`;

/**
 * The filtered-out roles of every day that match the query, newest day first: at most REJECTED_SEARCH_LIMIT of them,
 * with the count of all. A query shorter than MIN_REJECTED_SEARCH_LENGTH finds nothing.
 */
export const searchRejections = async (
  db: Queryable,
  userId: string,
  query: string,
): Promise<DroppedSearch> => {
  const trimmed = query.trim();
  if (trimmed.length < MIN_REJECTED_SEARCH_LENGTH) return { rows: [], totalCount: 0 };
  const { rows } = await db.query<{ total_count: unknown }>(SEARCH_REJECTIONS_SQL, [
    userId,
    trimmed.split(/\s+/).map(containsPattern),
    REJECTED_SEARCH_LIMIT,
  ]);
  return droppedSearchSchema.parse({ rows, totalCount: rows[0]?.total_count ?? 0 });
};
