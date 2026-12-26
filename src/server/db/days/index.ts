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
import type { Queryable } from '@/server/db/database';

/** What is wrong with the report of a day, to be read as "The report of <date> is <problem>." */
export interface DayProblem {
  date: string;
  problem: string;
}

/**
 * A day as it was read: its report, with what was left out of it when some entries are not in the expected shape, or
 * why the whole report is not in the expected shape.
 */
export type TrackedDay<Report = Day> =
  | { date: string; day: Report; problem: string | null }
  | { date: string; day: null; problem: string };

export interface DayHeads {
  /** The days whose report could be read, newest first, without their filtered-out roles. */
  days: DayHead[];
  /** The days whose report could not be read, and those that were read without some of their entries. */
  dayProblems: DayProblem[];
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
/** The lists of a run. Its matches and filtered-out roles are read one entry at a time, so a malformed entry fails alone. */
const headPartsSchema = z.object({
  boards: z.array(boardSchema),
  unread: z.array(unreadSchema),
  matches: z.array(z.unknown()),
});
const partsSchema = headPartsSchema.extend({ rejected: z.array(z.unknown()) });
type Parts = Pick<RunOfADay, 'boards' | 'unread' | 'matches' | 'rejected'>;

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
const RUN_HEAD_COLUMNS = `r.id, r.day, r.started_at, r.ended_at, r.is_first_run, r.checked, r.other_titles,
  coalesce((select jsonb_agg(to_jsonb(b) - 'run_id' order by b.name) from run_boards b where b.run_id = r.id), '[]') as boards,
  coalesce((select jsonb_agg(to_jsonb(u) - 'run_id' order by u.board) from run_unread u where u.run_id = r.id), '[]') as unread,
  coalesce((select jsonb_agg(m.entry order by m.position) from matches m where m.run_id = r.id), '[]') as matches`;
const RUN_COLUMNS = `${RUN_HEAD_COLUMNS},
  coalesce((select jsonb_agg(x.entry order by x.position) from rejections x where x.run_id = r.id), '[]') as rejected`;
const GOOD_RUNS = "from runs r where r.user_id = $1 and r.outcome = 'ok'";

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

/** A report, and what was left out of it; null when nothing was. */
interface ReadReport<Report> {
  report: Report;
  leftOut: string | null;
}

/** The entries of a list that are in the expected shape, and the problem of the first one that is not. */
const readEach = <Entry>(schema: z.ZodType<Entry>, entries: readonly unknown[]) => {
  const results = entries.map((entry) => schema.safeParse(entry));
  return {
    valid: results.flatMap((result) => (result.success ? [result.data] : [])),
    errors: results.flatMap((result) => (result.success ? [] : [result.error])),
  };
};

const countOf = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

/** The runs of a day with the entries that are in the expected shape, and what was left out of them. */
const readRuns = (
  runs: readonly RunRow[],
  readParts: (run: RunRow) => {
    parts: Parts;
    errors: { matches: z.ZodError[]; rejected: z.ZodError[] };
  },
): ReadReport<RunOfADay[]> => {
  const read = runs.map((run) => ({ run, ...readParts(run) }));
  const matchErrors = read.flatMap(({ errors }) => errors.matches);
  const rejectedErrors = read.flatMap(({ errors }) => errors.rejected);
  const first = matchErrors[0] ?? rejectedErrors[0];
  const leftOut = [
    matchErrors.length > 0 && countOf(matchErrors.length, 'listed role'),
    rejectedErrors.length > 0 && countOf(rejectedErrors.length, 'filtered-out role'),
  ].filter((part) => part !== false);
  return {
    report: read.map(({ run, parts }) => toRunOfADay(run, parts)),
    leftOut:
      first === undefined
        ? null
        : `partly in the expected shape: ${leftOut.join(' and ')} ${matchErrors.length + rejectedErrors.length === 1 ? 'is' : 'are'} left out (${describeProblem(first)})`,
  };
};

const foldHead = (date: string, runs: readonly RunRow[]): ReadReport<DayHead> => {
  const { report, leftOut } = readRuns(runs, (run) => {
    const { boards, unread, matches } = headPartsSchema.parse(run);
    const read = readEach(matchSchema, matches);
    return {
      parts: { boards, unread, matches: read.valid, rejected: [] },
      errors: { matches: read.errors, rejected: [] },
    };
  });
  return { report: dayHeadSchema.parse(foldDay(date, report)), leftOut };
};

const foldWholeDay = (date: string, runs: readonly RunRow[]): ReadReport<Day> => {
  const { report, leftOut } = readRuns(runs, (run) => {
    const { boards, unread, matches, rejected } = partsSchema.parse(run);
    const readMatches = readEach(matchSchema, matches);
    const readRejected = readEach(rejectedSchema, rejected);
    return {
      parts: { boards, unread, matches: readMatches.valid, rejected: readRejected.valid },
      errors: { matches: readMatches.errors, rejected: readRejected.errors },
    };
  });
  return { report: daySchema.parse(foldDay(date, report)), leftOut };
};

const track = <Report>(date: string, read: () => ReadReport<Report>): TrackedDay<Report> => {
  try {
    const { report, leftOut } = read();
    return { date, day: report, problem: leftOut };
  } catch (error) {
    return { date, day: null, problem: `not in the expected shape (${describeProblem(error)})` };
  }
};

/** The runs grouped by their date, in the order the rows came. */
const runsByDate = (rows: unknown[]): Map<string, RunRow[]> =>
  Map.groupBy(z.array(runRowSchema).parse(rows), ({ day }) => day);

/** The first day of year 1: JavaScript reads year 0, which PostgreSQL has not got, and refuses the query. */
const FIRST_STORABLE_DATE = '0001-01-01';

/** Whether the text names a day of the calendar as YYYY-MM-DD that PostgreSQL can hold as a date. */
export const isCalendarDate = (text: string): boolean => {
  const moment = new Date(`${text}T00:00:00Z`);
  return (
    !Number.isNaN(moment.getTime()) &&
    moment.toISOString().slice(0, 10) === text &&
    text >= FIRST_STORABLE_DATE
  );
};

const runsSignatureSchema = z.object({
  run_count: z.number().int(),
  last_id: z.number().int().nullable(),
});

interface Folded<Value> {
  signature: string;
  value: Value;
}

/**
 * A run that ended well is written with its matches and filtered-out roles in one transaction and never rewritten, so
 * the count and the newest id of such runs say whether what was folded from them is still the same.
 */
const readRunsSignature = async (db: Queryable, userId: string): Promise<string> => {
  const { rows } = await db.query(
    `select count(*) as run_count, max(r.id) as last_id ${GOOD_RUNS}`,
    [userId],
  );
  const { run_count, last_id } = runsSignatureSchema.parse(rows[0]);
  return `${run_count}:${last_id}`;
};

/**
 * Folding the whole history grows with every day, so the result is kept per person until a run ends well. The
 * signature is read before the history, so a run that ends in between is read again by the next request.
 */
const foldedOnce = async <Value>(
  kept: Map<string, Folded<Value>>,
  db: Queryable,
  userId: string,
  fold: () => Promise<Value>,
): Promise<Value> => {
  const signature = await readRunsSignature(db, userId);
  const folded = kept.get(userId);
  if (folded?.signature === signature) return folded.value;
  const value = await fold();
  kept.set(userId, { signature, value });
  return value;
};

const keptDayHeads = new Map<string, Folded<DayHeads>>();
const keptRejectedCounts = new Map<string, Folded<RejectedCounts>>();

const foldDayHeads = async (db: Queryable, userId: string): Promise<DayHeads> => {
  // The runs of one date in the order they started, which is the order foldDay() needs.
  const { rows } = await db.query(
    `select ${RUN_HEAD_COLUMNS} ${GOOD_RUNS} order by r.day desc, r.started_at, r.id`,
    [userId],
  );
  const tracked = [...runsByDate(rows)].map(([date, runs]) =>
    track(date, () => foldHead(date, runs)),
  );
  return {
    days: tracked.flatMap(({ day }) => (day === null ? [] : [day])),
    dayProblems: tracked.flatMap(({ date, problem }) =>
      problem === null ? [] : [{ date, problem }],
    ),
  };
};

/**
 * Every day of one person, newest first, folded from the runs of that day that ended well, without the roles it
 * filtered out: what the pages that list roles and count days need. A day whose runs or boards are not in the expected
 * shape is named in dayProblems instead, and so is a day read without the matches that are not.
 */
export const loadDayHeads = (db: Queryable, userId: string): Promise<DayHeads> =>
  foldedOnce(keptDayHeads, db, userId, () => foldDayHeads(db, userId));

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
      "select max(day) as day from runs where user_id = $1 and outcome = 'ok' and day < $2::date",
    ),
    nearest(
      "select min(day) as day from runs where user_id = $1 and outcome = 'ok' and day > $2::date",
    ),
  ]);
  return { older, newer };
};

const rejectedCountSchema = z.object({
  day: z.string(),
  board: z.string(),
  count: z.number().int(),
});

const countRejected = async (db: Queryable, userId: string): Promise<RejectedCounts> => {
  const { rows } = await db.query(
    `select r.day, x.entry ->> 'source' as board,
       count(distinct (x.entry ->> 'title', x.entry ->> 'company', x.entry ->> 'reason')) as count
     from rejections x join runs r on r.id = x.run_id
     where r.user_id = $1 and r.outcome = 'ok' and x.entry ->> 'source' is not null
       and coalesce(x.entry ->> 'stage', '') <> 'title'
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

/**
 * How many roles each board filtered out on each day of the runs that ended well. A role counts once per day for
 * each reason, as foldDay() keeps it: the distinct board, title, company and reason. A role dropped by the title rule
 * is not counted: it never was a candidate, and the chart would show little else. An entry without a board is left out.
 */
export const countRejectedByDayAndBoard = (
  db: Queryable,
  userId: string,
): Promise<RejectedCounts> =>
  foldedOnce(keptRejectedCounts, db, userId, () => countRejected(db, userId));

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
      x.id::text as id, r.day as date, x.entry ->> 'title' as title, x.entry ->> 'company' as company,
      coalesce(x.entry ->> 'reason', '') as reason, x.entry ->> 'url' as url, r.started_at, r.id as run_id, x.position
    from rejections x join runs r on r.id = x.run_id
    where r.user_id = $1 and r.outcome = 'ok'
      and ((x.entry ->> 'title') || ' ' || (x.entry ->> 'company')) ilike all ($2::text[])
    order by r.day, x.entry ->> 'source', x.entry ->> 'title', x.entry ->> 'company', x.entry ->> 'reason',
      r.started_at, r.id, x.position
  )
  select id, date, title, company, reason, url, count(*) over () as total_count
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
