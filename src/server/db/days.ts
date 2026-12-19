import { z } from 'zod';
import { MIN_REJECTED_SEARCH_LENGTH, REJECTED_SEARCH_LIMIT } from '@/core/constants/limits';
import { foldDay, type RunOfADay } from '@/core/domain/dayReport';
import { droppedSearchSchema, type DroppedSearch } from '@/core/schemas/droppedSearchSchema';
import { daySchema, matchSchema, rejectedSchema, type Day } from '@/core/schemas/daySchema';
import { describeProblem } from '@/core/utils/errors';
import type { Queryable } from './database';

export interface TrackedDay {
  date: string;
  /** Null when its runs are not in the expected shape. */
  day: Day | null;
  problem: string | null;
}

/** A run as a row holds it: the times are Dates, and ended_at is null while the run is open. */
const runRowSchema = z.object({
  id: z.number().int(),
  day: z.string(),
  started_at: z.date(),
  ended_at: z.date().nullable(),
  is_first_run: z.boolean(),
  checked: z.number().int(),
  other_titles: z.number().int(),
});
type RunRow = z.infer<typeof runRowSchema>;

const boardSchema = z.object({
  name: z.string(),
  listings: z.number().int(),
  fresh: z.number().int(),
  notes: z.array(z.string()),
});
const unreadSchema = z.object({ board: z.string(), reason: z.string() });
const partsSchema = z.object({
  boards: z.array(boardSchema),
  unread: z.array(unreadSchema),
  matches: z.array(matchSchema),
  rejected: z.array(rejectedSchema),
});

/** A row of what a run reported: the run it belongs to and what it gave. A match or a filtered-out role has its entry in a column of its own. */
const rowOfRunSchema = z.object({ run_id: z.number().int() }).loose();
type RowOfRun = z.infer<typeof rowOfRunSchema>;

/** What a board gave in a run, or why it could not be read: the row without the column that names its run. */
const columnsOf = (row: RowOfRun): unknown =>
  Object.fromEntries(Object.entries(row).filter(([column]) => column !== 'run_id'));
const entryOf = ({ entry }: RowOfRun): unknown => entry;

interface PartsOfRuns {
  readonly boards: ReadonlyMap<number, unknown[]>;
  readonly unread: ReadonlyMap<number, unknown[]>;
  readonly matches: ReadonlyMap<number, unknown[]>;
  readonly rejected: ReadonlyMap<number, unknown[]>;
}

/** What one table says the runs reported, grouped by run, in the order given. */
const rowsByRun = async (
  db: Queryable,
  columns: string,
  table: string,
  order: string,
  values: string[],
  toPart: (row: RowOfRun) => unknown,
): Promise<Map<number, unknown[]>> => {
  const { rows } = await db.query(
    `select x.run_id::int as run_id, ${columns} from ${table} x join runs r on r.id = x.run_id where r.user_id = $1 and r.outcome = $2 order by x.run_id, ${order}`,
    values,
  );
  const byRun = new Map<number, unknown[]>();
  for (const row of z.array(rowOfRunSchema).parse(rows))
    byRun.set(row.run_id, [...(byRun.get(row.run_id) ?? []), toPart(row)]);
  return byRun;
};

const toRunOfADay = (
  { id, started_at, ended_at, is_first_run, checked, other_titles }: RunRow,
  parts: PartsOfRuns,
): RunOfADay => ({
  id,
  startedAt: started_at,
  endedAt: ended_at,
  isFirstRun: is_first_run,
  checked,
  otherTitles: other_titles,
  ...partsSchema.parse({
    boards: parts.boards.get(id) ?? [],
    unread: parts.unread.get(id) ?? [],
    matches: parts.matches.get(id) ?? [],
    rejected: parts.rejected.get(id) ?? [],
  }),
});

const toTrackedDay = (date: string, runs: readonly RunRow[], parts: PartsOfRuns): TrackedDay => {
  try {
    return {
      date,
      day: daySchema.parse(
        foldDay(
          date,
          runs.map((run) => toRunOfADay(run, parts)),
        ),
      ),
      problem: null,
    };
  } catch (error) {
    return { date, day: null, problem: `not in the expected shape (${describeProblem(error)})` };
  }
};

/** Every day with runs that ended well, oldest first. */
const trackedDays = async (db: Queryable, userId: string): Promise<TrackedDay[]> => {
  const values: string[] = [userId, 'ok'];
  const part = (
    columns: string,
    table: string,
    order: string,
    toPart: (row: RowOfRun) => unknown,
  ): Promise<Map<number, unknown[]>> => rowsByRun(db, columns, table, order, values, toPart);
  const runRows = db.query(
    'select r.id::int as id, r.day::text as day, r.started_at, r.ended_at, r.is_first_run, r.checked, r.other_titles from runs r where r.user_id = $1 and r.outcome = $2 order by r.day, r.started_at, r.id',
    values,
  );
  const [runs, boards, unread, matches, rejected] = await Promise.all([
    runRows.then(({ rows }) => z.array(runRowSchema).parse(rows)),
    part('x.name, x.listings, x.fresh, x.notes', 'run_boards', 'x.name', columnsOf),
    part('x.board, x.reason', 'run_unread', 'x.board', columnsOf),
    part('x.position, x.entry', 'matches', 'x.position', entryOf),
    part('x.position, x.entry', 'rejections', 'x.position', entryOf),
  ]);

  const runsOfDay = new Map<string, RunRow[]>();
  for (const run of runs) runsOfDay.set(run.day, [...(runsOfDay.get(run.day) ?? []), run]);
  const parts = { boards, unread, matches, rejected };
  return [...runsOfDay].map(([date, dayRuns]) => toTrackedDay(date, dayRuns, parts)).reverse();
};

/** Every day of one person, newest first, each folded from the runs of that day that ended well. */
export const loadDays = (db: Queryable, userId: string): Promise<TrackedDay[]> =>
  trackedDays(db, userId);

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
