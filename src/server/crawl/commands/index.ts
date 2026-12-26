import { execFileSync } from 'node:child_process';
import { accessSync, constants as fsConstants } from 'node:fs';
import { delimiter as pathDelimiter, join } from 'node:path';

const PYTHON = 'python3';
/** ps answers at once; this only keeps a hung ps from holding a request. */
const PS_TIMEOUT_MS = 2000;
/** The interpreter every Mac has, for a PATH that holds no python3. find_jobs.py needs nothing but the standard library. */
const SYSTEM_PYTHON = '/usr/bin/python3';

const isExecutable = (file: string): boolean => {
  try {
    accessSync(file, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
};

export const resolvePythonPath = (pathEnvironment: string = process.env.PATH ?? ''): string => {
  const folder = pathEnvironment
    .split(pathDelimiter)
    .filter((entry) => entry !== '')
    .find((entry) => isExecutable(join(entry, PYTHON)));
  return folder === undefined ? SYSTEM_PYTHON : join(folder, PYTHON);
};

/** Seconds in a span that ps gives as [[days-]hours:]minutes:seconds; null for anything else. */
export const elapsedSeconds = (elapsed: string): number | null => {
  const match = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(elapsed.trim());
  if (match === null) return null;
  const [, days = '0', hours = '0', minutes = '0', seconds = '0'] = match;
  return ((Number(days) * 24 + Number(hours)) * 60 + Number(minutes)) * 60 + Number(seconds);
};

export const processStartedAt = (pid: number, now: Date = new Date()): Date | null => {
  try {
    const seconds = elapsedSeconds(
      execFileSync('ps', ['-o', 'etime=', '-p', String(pid)], {
        encoding: 'utf8',
        timeout: PS_TIMEOUT_MS,
      }),
    );
    return seconds === null ? null : new Date(now.getTime() - seconds * 1000);
  } catch {
    return null;
  }
};
