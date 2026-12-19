import { describe, expect, it } from 'vitest';
import { RECENT_RUNS_SHOWN } from '@/core/constants/limits';
import { makeRunRecord } from '@/test/dayFixture';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { hasOpenRun, readLatestRuns } from './index';
import { OWNER_ID } from '@/server/db/users';

const database = ownTestDatabase();

interface RunToStore {
  day?: string;
  startedAt?: string;
  endedAt?: string | null;
  pid?: number;
  outcome?: string;
  kind?: string;
}

const insertRun = async ({
  day = '2026-12-15',
  startedAt = '2026-12-15T13:54:10+01:00',
  endedAt = '2026-12-15T13:56:02+01:00',
  pid = 4242,
  outcome = 'ok',
  kind = 'crawl',
}: RunToStore = {}): Promise<void> => {
  await database.pool.query(
    'insert into runs (user_id, day, started_at, ended_at, pid, outcome, detail, kind) values ($1, $2::date, $3, $4, $5, $6, $7, $8)',
    [OWNER_ID, day, startedAt, endedAt, pid, outcome, '', kind],
  );
};

describe('runs', () => {
  it('is empty before the first run was recorded', async () => {
    expect(await readLatestRuns(database.pool, OWNER_ID, RECENT_RUNS_SHOWN)).toEqual({
      runs: [],
      problem: null,
    });
  });

  it('reads the latest records newest first, at most as many as asked', async () => {
    await emptyTables(database.pool);
    for (const day of ['2026-12-13', '2026-12-14', '2026-12-15']) {
      await insertRun({ day, startedAt: `${day}T09:00:00+01:00`, pid: 100 });
    }
    await insertRun({ startedAt: '2026-12-15T21:51:50+01:00', pid: 101 });

    const { runs, problem } = await readLatestRuns(database.pool, OWNER_ID, 2);

    expect(problem).toBeNull();
    expect(runs).toEqual([
      makeRunRecord({
        started_at: '2026-12-15T20:51:50.000Z',
        ended_at: '2026-12-15T12:56:02.000Z',
        pid: 101,
        detail: '',
      }),
      makeRunRecord({
        started_at: '2026-12-15T08:00:00.000Z',
        ended_at: '2026-12-15T12:56:02.000Z',
        pid: 100,
        detail: '',
      }),
    ]);
  });

  it('leaves out the records of the import and the rows that have no pid', async () => {
    await emptyTables(database.pool);
    await insertRun({ pid: 100 });
    await insertRun({ startedAt: '2026-12-15T10:00:00+01:00', pid: 101, kind: 'import' });
    await database.pool.query(
      'insert into runs (user_id, day, started_at, outcome, detail, pid) values ($1, $2::date, $3, $4, $5, null)',
      [OWNER_ID, '2026-12-15', '2026-12-15T11:00:00+01:00', 'ok', ''],
    );

    const { runs } = await readLatestRuns(database.pool, OWNER_ID, RECENT_RUNS_SHOWN);

    expect(runs.map(({ pid }) => pid)).toEqual([100]);
  });

  it('reads a record that is still open', async () => {
    await emptyTables(database.pool);
    await insertRun({ endedAt: null, outcome: 'running' });

    const { runs } = await readLatestRuns(database.pool, OWNER_ID, RECENT_RUNS_SHOWN);

    expect(runs[0]).toEqual(
      makeRunRecord({
        started_at: '2026-12-15T12:54:10.000Z',
        ended_at: '',
        outcome: 'running',
        detail: '',
      }),
    );
  });

  it('reports records that are not in the expected shape and shows none of them', async () => {
    await emptyTables(database.pool);
    await insertRun({ pid: 0 });

    const { runs, problem } = await readLatestRuns(database.pool, OWNER_ID, RECENT_RUNS_SHOWN);

    expect(runs).toEqual([]);
    expect(problem).toContain('The run records are not in the expected shape');
  });
});

describe('hasOpenRun', () => {
  it('is true for a record that is still open under the pid', async () => {
    await emptyTables(database.pool);
    await insertRun({ endedAt: null, outcome: 'running', pid: 4242 });
    await insertRun({ pid: 4243 });

    expect(await hasOpenRun(database.pool, OWNER_ID, 4242)).toBe(true);
    expect(await hasOpenRun(database.pool, OWNER_ID, 4243)).toBe(false);
    expect(await hasOpenRun(database.pool, OWNER_ID, 9999)).toBe(false);
    expect(await hasOpenRun(database.pool, OWNER_ID, undefined)).toBe(false);
  });
});
