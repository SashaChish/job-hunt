import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import {
  startRun,
  type RunSpawner,
  type SpawnedRun,
  type SpawnRequest,
  type StartRunContext,
} from './index';

const PYTHON = '/opt/homebrew/bin/python3';

const database = ownTestDatabase();

const runThat = (pid: number, hasEnded: boolean): SpawnedRun => ({
  pid,
  hasEnded,
  onEnd: () => undefined,
});

describe('startRun', () => {
  let folder: string;
  let logPath: string;

  const contextWith = (spawner: RunSpawner, waitMs = 5000): StartRunContext => ({
    spawner,
    db: database.pool,
    userId: OWNER_ID,
    crawl: { server: 'http://localhost:4321', token: 's3cret' },
    logPath,
    pythonPath: PYTHON,
    now: new Date(),
    waitMs,
    // The pid of every test is this process, which counts as started with each run.
    processStartedAt: (pid) => (pid === process.pid ? new Date() : null),
  });
  /** A run of an earlier start whose process is this one. */
  const openRunOfThisProcess = (): Promise<unknown> => {
    const now = new Date();
    return database.pool.query(
      "insert into runs (user_id, day, started_at, pid, outcome, detail) values ($1, $2::date, $3, $4, 'running', '')",
      [OWNER_ID, now.toISOString().slice(0, 10), now.toISOString(), process.pid],
    );
  };
  /** What the script does when it starts: claims the run in its environment with its lease. */
  const claim = ({ environment }: SpawnRequest): Promise<unknown> =>
    database.pool.query("update runs set outcome = 'running' where id = $1 and lease = $2", [
      Number(environment['CRAWL_RUN_ID']),
      environment['CRAWL_RUN_LEASE'],
    ]);
  const outcomes = async (): Promise<{ outcome: string; detail: string }[]> =>
    (
      await database.pool.query<{ outcome: string; detail: string }>(
        'select outcome, detail from runs order by id',
      )
    ).rows;

  beforeEach(async () => {
    await emptyTables(database.pool);
    folder = mkdtempSync(join(tmpdir(), 'start-'));
    mkdirSync(join(folder, 'logs'));
    logPath = join(folder, 'logs', 'run.log');
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('refuses while a run is active, and starts nothing', async () => {
    await openRunOfThisProcess();
    let startCount = 0;

    const result = await startRun(
      contextWith(() => {
        startCount += 1;
        return runThat(4242, true);
      }),
    );

    expect(result).toEqual({ kind: 'conflict' });
    expect(startCount).toBe(0);
  });

  it('opens the run, starts the script on its own with the run and its lease, and reports the run it claimed', async () => {
    let request: SpawnRequest | undefined;
    const spawner: RunSpawner = (spawnRequest) => {
      request = spawnRequest;
      void claim(spawnRequest);
      return runThat(process.pid, false);
    };

    const result = await startRun(contextWith(spawner));

    expect(result).toMatchObject({
      kind: 'started',
      status: {
        state: 'running',
        runs: [expect.objectContaining({ pid: process.pid, ended_at: '' })],
      },
    });
    const { rows } = await database.pool.query<{ id: number; lease: string }>(
      'select id, lease from runs',
    );
    expect(request).toEqual({
      command: PYTHON,
      args: [join(DASHBOARD_DIR, 'script', 'find_jobs.py')],
      cwd: DASHBOARD_DIR,
      environment: expect.objectContaining({
        CRAWL_SERVER: 'http://localhost:4321',
        CRAWL_TOKEN: 's3cret',
        CRAWL_RUN_ID: String(rows[0]?.id),
        CRAWL_RUN_LEASE: rows[0]?.lease,
      }),
      logPath,
    });
    expect(rows[0]?.lease).toMatch(/^[0-9a-f]{32}$/);
  });

  it('gives the script none of the secrets of the server but the crawl token', async () => {
    let request: SpawnRequest | undefined;
    process.env['JOBHUNT_TEST_SECRET'] = 'postgres://jobhunt:secret@127.0.0.1/jobhunt';
    try {
      await startRun(
        contextWith((spawnRequest) => {
          request = spawnRequest;
          return runThat(4242, true);
        }),
      );
    } finally {
      delete process.env['JOBHUNT_TEST_SECRET'];
    }

    expect(Object.keys(request?.environment ?? {})).not.toContain('JOBHUNT_TEST_SECRET');
    expect(Object.keys(request?.environment ?? {})).not.toContain('DATABASE_URL');
    expect(request?.environment['PATH']).toBe(process.env['PATH']);
  });

  it('reports a script that ends before it records a run, with the last line it printed since the start', async () => {
    writeFileSync(logPath, 'No new matches yesterday\n');

    const result = await startRun(
      contextWith(() => {
        appendFileSync(
          logPath,
          "Traceback (most recent call last):\nModuleNotFoundError: No module named 'matching'\n",
        );
        return runThat(4242, true);
      }),
    );

    expect(result).toEqual({
      kind: 'failed',
      message: "The script ended at once: ModuleNotFoundError: No module named 'matching'.",
    });
    expect(await outcomes()).toEqual([
      {
        outcome: 'failed',
        detail: "The script ended at once: ModuleNotFoundError: No module named 'matching'.",
      },
    ]);
  });

  it('says so when the script ended at once and printed nothing', async () => {
    expect(await startRun(contextWith(() => runThat(4242, true)))).toEqual({
      kind: 'failed',
      message: 'The script ended at once: it printed nothing.',
    });
  });

  it('starts nothing when the dashboard has no crawl token, and says why', async () => {
    let startCount = 0;

    const result = await startRun({
      ...contextWith(() => {
        startCount += 1;
        return runThat(4242, false);
      }),
      crawl: { server: 'http://localhost:4321', token: undefined },
    });

    expect(result).toEqual({
      kind: 'failed',
      message:
        'The dashboard has no crawl token, so the shortlist could not report back. Set CRAWL_TOKEN in .env.',
    });
    expect(startCount).toBe(0);
    expect(await outcomes()).toEqual([]);
  });

  it('closes the run as failed when its process could not be started', async () => {
    const result = await startRun(
      contextWith(() => ({ pid: undefined, hasEnded: true, onEnd: (end) => end() })),
    );

    expect(result).toEqual({
      kind: 'failed',
      message: `The script could not be started with ${PYTHON}.`,
    });
    expect(await outcomes()).toEqual([
      { outcome: 'failed', detail: `The script could not be started with ${PYTHON}.` },
    ]);
  });

  it('stops waiting when the script takes too long to claim its run, which the page then follows', async () => {
    const result = await startRun(contextWith(() => runThat(process.pid, false), 250));

    expect(result).toMatchObject({
      kind: 'started',
      status: { state: 'running', runs: [expect.objectContaining({ pid: process.pid })] },
    });
    expect(await outcomes()).toEqual([{ outcome: 'starting', detail: '' }]);
  });
});
