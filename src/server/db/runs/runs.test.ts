import { describe, expect, it } from 'vitest';
import { RECENT_RUNS_SHOWN } from '@/core/constants/limits';
import { makeRunRecord } from '@/test/dayFixture';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import {
  failUnclaimedRun,
  notePid,
  openRun,
  readLatestRuns,
  readOutcome,
  readSleepCutAt,
} from './index';
import { OWNER_ID } from '@/server/db/users';

const database = ownTestDatabase();

interface RunToStore {
  day?: string;
  startedAt?: string;
  endedAt?: string | null;
  pid?: number;
  outcome?: string;
  kind?: string;
  slept?: boolean;
}

const insertRun = async ({
  day = '2026-12-15',
  startedAt = '2026-12-15T13:54:10+01:00',
  endedAt = '2026-12-15T13:56:02+01:00',
  pid = 4242,
  outcome = 'ok',
  kind = 'crawl',
  slept = false,
}: RunToStore = {}): Promise<void> => {
  await database.pool.query(
    'insert into runs (user_id, day, started_at, ended_at, pid, outcome, detail, kind, slept) values ($1, $2::date, $3, $4, $5, $6, $7, $8, $9)',
    [OWNER_ID, day, startedAt, endedAt, pid, outcome, '', kind, slept],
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

const NOW = new Date('2026-12-15T14:00:00+01:00');
const LEASE = '0123456789abcdef0123456789abcdef';
const gone = () => null;
const startedAt = (moment: string) => () => new Date(moment);

const open = (processStartedAt: (pid: number) => Date | null = gone, now = NOW) =>
  openRun(database.pool, OWNER_ID, { day: '2026-12-15', lease: LEASE }, { now, processStartedAt });

describe('openRun', () => {
  it('opens a record that waits for the script, under its lease, without a pid', async () => {
    await emptyTables(database.pool);

    const opened = await open();

    expect(opened).toEqual({ kind: 'opened', runId: expect.any(Number) });
    if (opened.kind !== 'opened') return;
    const { rows } = await database.pool.query(
      'select outcome, pid, lease, day, started_at from runs where id = $1',
      [opened.runId],
    );
    expect(rows).toEqual([
      { outcome: 'starting', pid: null, lease: LEASE, day: '2026-12-15', started_at: NOW },
    ]);
    expect(await readOutcome(database.pool, OWNER_ID, opened.runId)).toBe('starting');
    expect((await readLatestRuns(database.pool, OWNER_ID, RECENT_RUNS_SHOWN)).runs).toEqual([]);
    await notePid(database.pool, OWNER_ID, opened.runId, 4242);
    expect((await readLatestRuns(database.pool, OWNER_ID, RECENT_RUNS_SHOWN)).runs).toEqual([
      expect.objectContaining({ pid: 4242, outcome: 'running', ended_at: '' }),
    ]);
  });

  it('refuses while the process of an open record is the one that run started', async () => {
    await emptyTables(database.pool);
    await insertRun({
      startedAt: '2026-12-15T13:30:00+01:00',
      endedAt: null,
      outcome: 'running',
      pid: 4242,
    });

    expect(await open(startedAt('2026-12-15T13:30:01+01:00'))).toEqual({ kind: 'conflict' });
  });

  it('refuses while the dashboard is still starting the process of an open record', async () => {
    await emptyTables(database.pool);
    await open(gone, new Date('2026-12-15T13:59:58+01:00'));

    expect(await open()).toEqual({ kind: 'conflict' });
  });

  it('closes an open record whose process is gone or is a later one, then opens a new one', async () => {
    await emptyTables(database.pool);
    await insertRun({
      startedAt: '2026-12-15T09:00:00+01:00',
      endedAt: null,
      outcome: 'running',
      pid: 4242,
    });

    const opened = await open(startedAt('2026-12-15T12:00:00+01:00'));

    expect(opened.kind).toBe('opened');
    const { rows } = await database.pool.query<{ outcome: string; detail: string }>(
      'select outcome, detail from runs order by id',
    );
    expect(rows).toEqual([
      { outcome: 'interrupted', detail: 'the process was killed or the Mac was restarted' },
      { outcome: 'starting', detail: '' },
    ]);
  });

  it('lets one of two starts of one moment open a record', async () => {
    await emptyTables(database.pool);

    const openings = await Promise.all([open(), open(), open()]);

    expect(openings.filter(({ kind }) => kind === 'opened')).toHaveLength(1);
    expect(openings.filter(({ kind }) => kind === 'conflict')).toHaveLength(2);
  });
});

describe('failUnclaimedRun', () => {
  it('closes a record the script never claimed, with the reason, and leaves a claimed one', async () => {
    await emptyTables(database.pool);
    const opened = await open();
    if (opened.kind !== 'opened') throw new Error('The run did not open.');

    await failUnclaimedRun(database.pool, OWNER_ID, opened.runId, {
      detail: 'no python3',
      now: NOW,
    });

    expect(await readOutcome(database.pool, OWNER_ID, opened.runId)).toBe('failed');
    await insertRun({
      startedAt: '2026-12-15T14:01:00+01:00',
      endedAt: null,
      outcome: 'running',
      pid: 5151,
    });
    const { rows } = await database.pool.query<{ id: number }>(
      "select id from runs where outcome = 'running'",
    );
    await failUnclaimedRun(database.pool, OWNER_ID, rows[0].id, { detail: 'late', now: NOW });
    expect(await readOutcome(database.pool, OWNER_ID, rows[0].id)).toBe('running');
    expect(await readOutcome(database.pool, OWNER_ID, rows[0].id + 1000)).toBeUndefined();
  });
});

describe('readSleepCutAt', () => {
  it('is null for a day without a run, or with one that did not end by sleep', async () => {
    await emptyTables(database.pool);

    expect(await readSleepCutAt(database.pool, OWNER_ID, '2026-12-15')).toBeNull();
    await insertRun({ outcome: 'interrupted' });
    expect(await readSleepCutAt(database.pool, OWNER_ID, '2026-12-15')).toBeNull();
  });

  it("is when the day's latest run was cut by sleep", async () => {
    await emptyTables(database.pool);
    await insertRun({ outcome: 'interrupted', slept: true });

    expect(await readSleepCutAt(database.pool, OWNER_ID, '2026-12-15')).toEqual(
      new Date('2026-12-15T13:56:02+01:00'),
    );
  });

  it('is not met by a run cut by sleep that a later run of the day followed, nor on another day', async () => {
    await emptyTables(database.pool);
    await insertRun({ outcome: 'interrupted', slept: true });
    expect(await readSleepCutAt(database.pool, OWNER_ID, '2026-12-14')).toBeNull();

    await insertRun({ startedAt: '2026-12-15T13:58:10+01:00', pid: 5151 });
    expect(await readSleepCutAt(database.pool, OWNER_ID, '2026-12-15')).toBeNull();
  });
});
