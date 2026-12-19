import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptyTables, ownTestDatabase } from '@/core/store/testDatabase';
import { OWNER_ID } from '@/core/store/users';
import {
  startRun,
  type RunSpawner,
  type SpawnedRun,
  type SpawnRequest,
  type StartRunContext,
} from './runStart';

const PYTHON = '/opt/homebrew/bin/python3';

const database = ownTestDatabase();

const runThat = (pid: number | undefined, hasEnded: boolean): SpawnedRun => ({
  pid,
  hasEnded,
  onEnd: () => undefined,
});

describe('startRun', () => {
  let folder: string;
  let logPath: string;

  const contextWith = (
    spawner: RunSpawner,
    waitMs = 5000,
    token: string | undefined = 's3cret',
  ): StartRunContext => ({
    spawner,
    db: database.pool,
    userId: OWNER_ID,
    crawl: { server: 'http://localhost:4321', token },
    logPath,
    pythonPath: PYTHON,
    now: new Date(),
    waitMs,
  });
  /** The record the script makes when it starts: open, under its pid, started now by the clock of the dashboard. */
  const openRun = (pid: number): Promise<unknown> => {
    const now = new Date();
    return database.pool.query(
      "insert into runs (user_id, day, started_at, pid, outcome, detail) values ($1, $2::date, $3, $4, 'running', '')",
      [OWNER_ID, now.toISOString().slice(0, 10), now.toISOString(), pid],
    );
  };

  beforeEach(async () => {
    await emptyTables(database.pool);
    folder = mkdtempSync(join(tmpdir(), 'start-'));
    mkdirSync(join(folder, 'state'));
    logPath = join(folder, 'state', 'run.log');
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('refuses while a run is active, and starts nothing', async () => {
    await openRun(process.pid);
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

  it('starts the script on its own and reports the run it recorded', async () => {
    let request: SpawnRequest | undefined;
    const spawner: RunSpawner = (spawnRequest) => {
      request = spawnRequest;
      void openRun(process.pid);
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
    expect(request).toEqual({
      command: PYTHON,
      args: [join(DASHBOARD_DIR, 'script', 'find_jobs.py')],
      cwd: DASHBOARD_DIR,
      environment: { CRAWL_SERVER: 'http://localhost:4321', CRAWL_TOKEN: 's3cret' },
      logPath,
    });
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
  });

  it('says so when the script could not be started and printed nothing', async () => {
    expect(await startRun(contextWith(() => runThat(undefined, true)))).toEqual({
      kind: 'failed',
      message: 'The script ended at once: it printed nothing.',
    });
  });

  it('starts nothing when the dashboard has no crawl token, and says why', async () => {
    let startCount = 0;

    const result = await startRun(
      contextWith(
        () => {
          startCount += 1;
          return runThat(4242, false);
        },
        5000,
        '',
      ),
    );

    expect(result).toEqual({
      kind: 'failed',
      message:
        'The dashboard has no crawl token, so the shortlist could not report back. Set CRAWL_TOKEN in .env.',
    });
    expect(startCount).toBe(0);
  });

  it('stops waiting when the script takes too long to record its run', async () => {
    const result = await startRun(contextWith(() => runThat(999_999, false), 250));

    expect(result).toMatchObject({ kind: 'started', status: { state: 'none', runs: [] } });
  });
});
