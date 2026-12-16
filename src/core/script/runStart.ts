import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { MAX_RUN_LOG_CHARS, RUN_START_WAIT_MS } from '@/core/constants/limits';
import { toRunStatus } from '@/core/domain/scriptRun';
import type { RunStatus } from '@/core/schemas/runSchema';
import { scriptPath, scriptRunLogPath, scriptRunsPath } from '@/core/store/paths';
import { readRunsFile } from '@/core/store/runsFile';
import { isPidAlive, resolvePythonPath } from './commands';

const START_POLL_MS = 100;

export interface SpawnRequest {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  /** The file the process writes everything it prints to. */
  readonly logPath: string;
}

export interface SpawnedRun {
  readonly pid: number | undefined;
  /** True once the process has ended, or could not be started. */
  readonly hasEnded: boolean;
  onEnd: (handler: () => void) => void;
}

export type RunSpawner = (request: SpawnRequest) => SpawnedRun;

export type StartRunResult =
  | { readonly kind: 'started'; readonly status: RunStatus }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'failed'; readonly message: string };

/** What a start works with. Every part can be replaced, so the tests use a temporary folder and a fake spawner. */
export interface StartRunContext {
  readonly spawner: RunSpawner;
  readonly runsPath: string;
  readonly logPath: string;
  readonly pythonPath: string;
  readonly now: Date;
  readonly waitMs: number;
}

/** How a start ended: the script recorded its run, or ended before it could, or is still starting. */
type StartOutcome = 'recorded' | 'ended' | 'unconfirmed';

/**
 * Starts the process on its own, so that it outlives a reload of the dev server: its output goes to the log file, and
 * nothing is kept in memory that a later request would need.
 */
const spawnDetached: RunSpawner = ({ command, args, cwd, logPath }) => {
  const log = openSync(logPath, 'a');
  const child = spawn(command, [...args], { cwd, detached: true, stdio: ['ignore', log, log] });
  child.unref();
  closeSync(log);
  let hasEnded = false;
  const onEndHandlers: Array<() => void> = [];
  const end = (): void => {
    hasEnded = true;
    onEndHandlers.forEach((handler) => handler());
  };
  child.once('exit', end);
  child.once('error', end);
  return {
    pid: child.pid,
    get hasEnded() {
      return hasEnded;
    },
    onEnd: (handler) => {
      if (hasEnded) handler();
      else onEndHandlers.push(handler);
    },
  };
};

const defaultStartRunContext = (): StartRunContext => ({
  spawner: spawnDetached,
  runsPath: scriptRunsPath,
  logPath: scriptRunLogPath,
  pythonPath: resolvePythonPath(),
  now: new Date(),
  waitMs: RUN_START_WAIT_MS,
});

const wait = (delayMs: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });

const fileSize = (file: string): number => (existsSync(file) ? statSync(file).size : 0);

const hasRecordOf = (pid: number | undefined, runsPath: string): boolean =>
  readRunsFile(runsPath).runs.some((record) => record.pid === pid);

/** Waits until the script has written the record of this run, or has ended, or has taken longer than a start may. */
const waitForRecord = async (run: SpawnedRun, context: StartRunContext): Promise<StartOutcome> => {
  let isEnded = false;
  run.onEnd(() => {
    isEnded = true;
  });
  const deadline = Date.now() + context.waitMs;
  for (;;) {
    if (hasRecordOf(run.pid, context.runsPath)) return 'recorded';
    if (isEnded || run.hasEnded) return 'ended';
    if (Date.now() >= deadline) return 'unconfirmed';
    await wait(START_POLL_MS);
  }
};

/** The last line the script printed since the start, which is where a Python that cannot begin says why. */
const lastPrintedLine = (logPath: string, offset: number): string => {
  const printed = existsSync(logPath) ? readFileSync(logPath).subarray(offset).toString('utf8') : '';
  const line = printed.trimEnd().split('\n').at(-1)?.trim() ?? '';
  return line === '' ? 'it printed nothing' : line.slice(-MAX_RUN_LOG_CHARS);
};

/** Starts one run of find_jobs.py and waits until it has recorded itself, so the page is never told of a run that never began. */
export const startRun = async (context: StartRunContext = defaultStartRunContext()): Promise<StartRunResult> => {
  const statusNow = (): RunStatus => toRunStatus(readRunsFile(context.runsPath), { now: context.now, isAlive: isPidAlive });
  if (statusNow().state === 'running') return { kind: 'conflict' };

  mkdirSync(dirname(context.logPath), { recursive: true });
  const logOffset = fileSize(context.logPath);
  const run = context.spawner({ command: context.pythonPath, args: [scriptPath], cwd: DASHBOARD_DIR, logPath: context.logPath });
  if ((await waitForRecord(run, context)) === 'ended') {
    return { kind: 'failed', message: `The script ended at once: ${lastPrintedLine(context.logPath, logOffset)}.` };
  }
  return { kind: 'started', status: statusNow() };
};
