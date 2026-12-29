import type { Pool } from 'pg';
import { z } from 'zod';
import { isRunGoingOn, type RunContext } from '@/core/domain/scriptRun';
import type { RunRecord } from '@/core/schemas/runSchema';
import { describeProblem } from '@/core/utils/errors';
import { inTransaction, type Queryable } from '@/server/db/database';

const STORED_OUTCOMES = ['starting', 'running', 'ok', 'failed', 'interrupted'] as const;
export type StoredOutcome = (typeof STORED_OUTCOMES)[number];
const OPEN_OUTCOMES: readonly StoredOutcome[] = ['starting', 'running'];
const INTERRUPTED_DETAIL = 'the process was killed or the Mac was restarted';
const UNIQUE_VIOLATION = '23505';

const runRowSchema = z.object({
  started_at: z.date(),
  pid: z.number().int().positive(),
  ended_at: z.date().nullable(),
  outcome: z.enum(STORED_OUTCOMES),
  detail: z.string(),
});
type RunRow = z.infer<typeof runRowSchema>;
const openRowSchema = z.object({
  pid: z.number().int().positive().nullable(),
  started_at: z.date(),
});
const dayRunRowSchema = z.object({
  outcome: z.enum(STORED_OUTCOMES),
  slept: z.boolean(),
  ended_at: z.date().nullable(),
});

export interface Runs {
  runs: RunRecord[];
  problem: string | null;
}

const toRunRecord = ({ started_at, pid, ended_at, outcome, detail }: RunRow): RunRecord => ({
  started_at: started_at.toISOString(),
  pid,
  ended_at: ended_at === null ? '' : ended_at.toISOString(),
  outcome: outcome === 'starting' ? 'running' : outcome,
  detail,
});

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

export const readSleepCutAt = async (
  db: Queryable,
  userId: string,
  day: string,
): Promise<Date | null> => {
  const { rows } = await db.query(
    "select outcome, slept, ended_at from runs where user_id = $1 and day = $2::date and kind = 'crawl' order by started_at desc, id desc limit 1",
    [userId, day],
  );
  const latest = z.array(dayRunRowSchema).parse(rows)[0];
  return latest !== undefined && latest.outcome === 'interrupted' && latest.slept
    ? latest.ended_at
    : null;
};

export type RunOpening =
  { readonly kind: 'opened'; readonly runId: number } | { readonly kind: 'conflict' };

const codeOf = (error: unknown): unknown =>
  error instanceof Error && 'code' in error ? error.code : undefined;

/**
 * The lock and the index on the open record keep two starts of one moment from both opening one.
 */
export const openRun = async (
  pool: Pool,
  userId: string,
  { day, lease }: { day: string; lease: string },
  context: RunContext,
): Promise<RunOpening> => {
  try {
    return await inTransaction(pool, async (client) => {
      await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `runs|${userId}`,
      ]);
      const open = z
        .array(openRowSchema)
        .parse(
          (
            await client.query(
              'select pid, started_at from runs where user_id = $1 and outcome = any($2) for update',
              [userId, OPEN_OUTCOMES],
            )
          ).rows,
        );
      if (
        open.some(({ pid, started_at }) =>
          isRunGoingOn({ pid, started_at: started_at.toISOString() }, context),
        )
      )
        return { kind: 'conflict' };
      await client.query(
        'update runs set outcome = $2, detail = $3, ended_at = $4 where user_id = $1 and outcome = any($5)',
        [userId, 'interrupted', INTERRUPTED_DETAIL, context.now, OPEN_OUTCOMES],
      );
      const { rows } = await client.query(
        "insert into runs (user_id, day, started_at, outcome, detail, lease) values ($1, $2::date, $3, 'starting', '', $4) returning id",
        [userId, day, context.now, lease],
      );
      return {
        kind: 'opened',
        runId: z.array(z.object({ id: z.number().int() })).parse(rows)[0].id,
      };
    });
  } catch (error) {
    if (codeOf(error) === UNIQUE_VIOLATION) return { kind: 'conflict' };
    throw error;
  }
};

export const notePid = async (
  db: Queryable,
  userId: string,
  runId: number,
  pid: number,
): Promise<void> => {
  await db.query('update runs set pid = $3 where id = $1 and user_id = $2', [runId, userId, pid]);
};

export const readOutcome = async (
  db: Queryable,
  userId: string,
  runId: number,
): Promise<StoredOutcome | undefined> => {
  const { rows } = await db.query('select outcome from runs where id = $1 and user_id = $2', [
    runId,
    userId,
  ]);
  return z.array(z.object({ outcome: z.enum(STORED_OUTCOMES) })).parse(rows)[0]?.outcome;
};

export const failUnclaimedRun = async (
  db: Queryable,
  userId: string,
  runId: number,
  { detail, now }: { detail: string; now: Date },
): Promise<void> => {
  await db.query(
    "update runs set outcome = 'failed', detail = $3, ended_at = $4 where id = $1 and user_id = $2 and outcome = 'starting'",
    [runId, userId, detail, now],
  );
};
