import { z } from 'zod';
import { RUN_OUTCOMES, type RunRecord } from '@/core/schemas/runSchema';
import { describeProblem } from '@/core/utils/errors';
import type { Queryable } from '@/server/db/database';

/** A record as a row holds it: the times are Dates, and ended_at is null while the run is open. */
const runRowSchema = z.object({
  started_at: z.date(),
  pid: z.number().int().positive(),
  ended_at: z.date().nullable(),
  outcome: z.enum(RUN_OUTCOMES),
  detail: z.string(),
});
type RunRow = z.infer<typeof runRowSchema>;

export interface Runs {
  /** The latest records, newest first. Empty when they are not in the expected shape. */
  runs: RunRecord[];
  /** Null unless the records are not in the expected shape. */
  problem: string | null;
}

const toRunRecord = ({ started_at, pid, ended_at, outcome, detail }: RunRow): RunRecord => ({
  started_at: started_at.toISOString(),
  pid,
  ended_at: ended_at === null ? '' : ended_at.toISOString(),
  outcome,
  detail,
});

/** The latest records of the crawls, at most `limit`, newest first. The records the import made are left out. */
export const readLatestRuns = async (
  db: Queryable,
  userId: string,
  limit: number,
): Promise<Runs> => {
  const { rows } = await db.query(
    'select started_at, pid, ended_at, outcome, detail from runs where user_id = $1 and kind = $2 and pid is not null order by started_at desc, id desc limit $3',
    [userId, 'crawl', limit],
  );
  try {
    return { runs: z.array(runRowSchema).parse(rows).map(toRunRecord), problem: null };
  } catch (error) {
    return {
      runs: [],
      problem: `The run records are not in the expected shape (${describeProblem(error)})`,
    };
  }
};

/** Whether a crawl of this person is open under a pid: the record the script makes when it starts. */
export const hasOpenRun = async (
  db: Queryable,
  userId: string,
  pid: number | undefined,
): Promise<boolean> => {
  if (pid === undefined) return false;
  const { rows } = await db.query<{ open: boolean }>(
    'select exists(select 1 from runs where user_id = $1 and pid = $2 and outcome = $3) as open',
    [userId, pid, 'running'],
  );
  return rows[0]?.open === true;
};
