import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeRunRecord } from '@/core/schemas/dayFixture';
import { scriptPath } from '@/core/store/paths';
import { startRun, type RunSpawner, type SpawnedRun, type SpawnRequest, type StartRunContext } from './runStart';

const PYTHON = '/opt/homebrew/bin/python3';

const runThat = (pid: number | undefined, hasEnded: boolean): SpawnedRun => ({ pid, hasEnded, onEnd: () => undefined });

describe('startRun', () => {
  let folder: string;
  let runsPath: string;
  let logPath: string;

  const contextWith = (spawner: RunSpawner, waitMs = 1000): StartRunContext => ({ spawner, runsPath, logPath, pythonPath: PYTHON, now: new Date(), waitMs });
  const writeRuns = (records: ReturnType<typeof makeRunRecord>[]): void => {
    mkdirSync(join(folder, 'state'), { recursive: true });
    writeFileSync(runsPath, JSON.stringify(records));
  };
  const openRun = (): ReturnType<typeof makeRunRecord> =>
    makeRunRecord({ started_at: new Date().toISOString(), pid: process.pid, ended_at: '', outcome: 'running', detail: '' });

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'start-'));
    runsPath = join(folder, 'state', 'runs.json');
    logPath = join(folder, 'state', 'run.log');
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('refuses while a run is active, and starts nothing', async () => {
    writeRuns([openRun()]);
    let startCount = 0;

    const result = await startRun(contextWith(() => {
      startCount += 1;
      return runThat(4242, true);
    }));

    expect(result).toEqual({ kind: 'conflict' });
    expect(startCount).toBe(0);
  });

  it('starts the script on its own and reports the run it recorded', async () => {
    let request: SpawnRequest | undefined;
    const spawner: RunSpawner = (spawnRequest) => {
      request = spawnRequest;
      writeRuns([openRun()]);
      return runThat(process.pid, false);
    };

    const result = await startRun(contextWith(spawner));

    expect(result).toMatchObject({ kind: 'started', status: { state: 'running', runs: [expect.objectContaining({ pid: process.pid })] } });
    expect(request).toEqual({ command: PYTHON, args: [scriptPath], cwd: DASHBOARD_DIR, logPath });
  });

  it('reports a script that ends before it records a run, with the last line it printed since the start', async () => {
    mkdirSync(join(folder, 'state'), { recursive: true });
    writeFileSync(logPath, 'No new matches yesterday\n');

    const result = await startRun(
      contextWith(() => {
        appendFileSync(logPath, "Traceback (most recent call last):\nModuleNotFoundError: No module named 'matching'\n");
        return runThat(4242, true);
      }),
    );

    expect(result).toEqual({ kind: 'failed', message: "The script ended at once: ModuleNotFoundError: No module named 'matching'." });
  });

  it('says so when the script could not be started and printed nothing', async () => {
    expect(await startRun(contextWith(() => runThat(undefined, true)))).toEqual({ kind: 'failed', message: 'The script ended at once: it printed nothing.' });
  });

  it('stops waiting when the script takes too long to record its run', async () => {
    const result = await startRun(contextWith(() => runThat(999_999, false), 250));

    expect(result).toMatchObject({ kind: 'started', status: { state: 'none', runs: [] } });
  });
});
