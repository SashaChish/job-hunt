import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Pool } from 'pg';
import {
  CRAWL_RUN_ID_VARIABLE,
  CRAWL_RUN_LEASE_VARIABLE,
  CRAWL_SERVER_VARIABLE,
  CRAWL_TOKEN_VARIABLE,
} from '@/core/constants/crawl';
import { MAX_RUN_LOG_CHARS, RECENT_RUNS_SHOWN, RUN_START_WAIT_MS } from '@/core/constants/limits';
import { toRunStatus, type RunContext } from '@/core/domain/scriptRun';
import type { RunStatus } from '@/core/schemas/runSchema';
import { todayLocalDate } from '@/core/utils/formatDate';
import { scriptPath, scriptRunLogPath } from '@/server/crawl/paths';
import { failUnclaimedRun, notePid, openRun, readLatestRuns, readOutcome } from '@/server/db/runs';
import { processStartedAt, resolvePythonPath } from '@/server/crawl/commands';

const START_POLL_MS = 100;

export interface SpawnRequest {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  /** The file the process writes everything it prints to. */
  readonly logPath: string;
  /** Everything the process has in its environment: a few variables of the server, and what the run needs. */
  readonly environment: Readonly<Record<string, string>>;
}

export interface SpawnedRun {
  readonly pid: number | undefined;
  /** True once the process has ended, or could not be started. */
  readonly hasEnded: boolean;
  onEnd: (handler: () => void) => void;
}

export type RunSpawner = (request: SpawnRequest) => SpawnedRun;

/** How the script reaches the dashboard again: its address, and the token the crawl endpoints ask for. */
export interface CrawlAccess {
  readonly server: string;
  readonly token: string | undefined;
}

export type StartRunResult =
  | { readonly kind: 'started'; readonly status: RunStatus }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'failed'; readonly message: string };

/** What a start works with. Every part can be replaced, so the tests use a temporary folder and a fake spawner. */
export interface StartRunContext {
  readonly spawner: RunSpawner;
  readonly db: Pool;
  readonly userId: string;
  readonly crawl: CrawlAccess;
  /** The file the process writes everything it prints to. */
  readonly logPath: string;
  readonly pythonPath: string;
  readonly now: Date;
  readonly waitMs: number;
  /** When the process with a pid started; null when there is none. */
  readonly processStartedAt: RunContext['processStartedAt'];
}

/** How a start ended: the script claimed its run, or ended before it could, or is still starting. */
type StartOutcome = 'claimed' | 'ended' | 'unconfirmed';

/**
 * What the script takes from the server's environment: where to find python3's own needs and the words of the
 * machine. The rest, such as the address and the password of the database, stays with the server.
 */
const INHERITED_VARIABLES = ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TZ', 'TMPDIR'] as const;

const inheritedEnvironment = (): Record<string, string> =>
  Object.fromEntries(
    INHERITED_VARIABLES.flatMap((name) => {
      const value = process.env[name];
      return value === undefined ? [] : [[name, value]];
    }),
  );

/**
 * Starts the process on its own, so that it outlives a reload of the dev server: its output goes to the log file, and
 * nothing is kept in memory that a later request would need.
 */
const spawnDetached: RunSpawner = ({ command, args, cwd, environment, logPath }) => {
  const log = openSync(logPath, 'a');
  const child = spawn(command, [...args], {
    cwd,
    detached: true,
    env: { ...environment },
    stdio: ['ignore', log, log],
  });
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

export const defaultStartRunContext = (
  db: Pool,
  userId: string,
  crawl: CrawlAccess,
): StartRunContext => ({
  spawner: spawnDetached,
  db,
  userId,
  crawl,
  logPath: scriptRunLogPath,
  pythonPath: resolvePythonPath(),
  now: new Date(),
  waitMs: RUN_START_WAIT_MS,
  processStartedAt,
});

const wait = (delayMs: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });

const fileSize = (file: string): number => (existsSync(file) ? statSync(file).size : 0);

const statusNow = async (context: StartRunContext): Promise<RunStatus> =>
  toRunStatus(await readLatestRuns(context.db, context.userId, RECENT_RUNS_SHOWN), {
    now: new Date(),
    processStartedAt: context.processStartedAt,
  });

/** Waits until the script has claimed the run, or has ended, or has taken longer than a start may. */
const waitForClaim = async (
  runId: number,
  run: SpawnedRun,
  context: StartRunContext,
): Promise<StartOutcome> => {
  let isEnded = false;
  run.onEnd(() => {
    isEnded = true;
  });
  const deadline = Date.now() + context.waitMs;
  for (;;) {
    if ((await readOutcome(context.db, context.userId, runId)) !== 'starting') return 'claimed';
    if (isEnded || run.hasEnded) return 'ended';
    if (Date.now() >= deadline) return 'unconfirmed';
    await wait(START_POLL_MS);
  }
};

/** The last line the script printed since the start, which is where a Python that cannot begin says why. */
const lastPrintedLine = (logPath: string, offset: number): string => {
  const printed = existsSync(logPath)
    ? readFileSync(logPath).subarray(offset).toString('utf8')
    : '';
  const line = printed.trimEnd().split('\n').at(-1)?.trim() ?? '';
  return line === '' ? 'it printed nothing' : line.slice(-MAX_RUN_LOG_CHARS);
};

/**
 * Starts one run of find_jobs.py: opens its record, starts the process with the run id and a lease that claims it,
 * and waits until the script has claimed it, so the page is never told of a run that never began. A start that fails
 * after the record was opened closes it as failed, with the reason, so the Run tab and the Inbox show it.
 */
export const startRun = async (context: StartRunContext): Promise<StartRunResult> => {
  if (context.crawl.token === undefined) {
    return {
      kind: 'failed',
      message: `The dashboard has no crawl token, so the shortlist could not report back. Set ${CRAWL_TOKEN_VARIABLE} in .env.`,
    };
  }
  const lease = randomBytes(16).toString('hex');
  const opening = await openRun(
    context.db,
    context.userId,
    { day: todayLocalDate(context.now), lease },
    { now: context.now, processStartedAt: context.processStartedAt },
  );
  if (opening.kind === 'conflict') return { kind: 'conflict' };
  const { runId } = opening;
  const fail = async (message: string): Promise<StartRunResult> => {
    await failUnclaimedRun(context.db, context.userId, runId, { detail: message, now: new Date() });
    return { kind: 'failed', message };
  };

  mkdirSync(dirname(context.logPath), { recursive: true });
  const logOffset = fileSize(context.logPath);
  const run = context.spawner({
    command: context.pythonPath,
    args: [scriptPath],
    cwd: DASHBOARD_DIR,
    environment: {
      ...inheritedEnvironment(),
      [CRAWL_SERVER_VARIABLE]: context.crawl.server,
      [CRAWL_TOKEN_VARIABLE]: context.crawl.token,
      [CRAWL_RUN_ID_VARIABLE]: String(runId),
      [CRAWL_RUN_LEASE_VARIABLE]: lease,
    },
    logPath: context.logPath,
  });
  if (run.pid === undefined)
    return fail(`The script could not be started with ${context.pythonPath}.`);
  await notePid(context.db, context.userId, runId, run.pid);
  if ((await waitForClaim(runId, run, context)) === 'ended')
    return fail(`The script ended at once: ${lastPrintedLine(context.logPath, logOffset)}.`);
  return { kind: 'started', status: await statusNow(context) };
};
