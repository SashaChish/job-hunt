import { accessSync, constants as fsConstants } from 'node:fs';
import { delimiter as pathDelimiter, join } from 'node:path';

const PYTHON = 'python3';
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

/** The python3 the dashboard starts the shortlist with: the first one on the PATH of the server, else the interpreter every Mac has. find_jobs.py needs nothing but the standard library. */
export const resolvePythonPath = (pathEnvironment: string = process.env.PATH ?? ''): string => {
  const folder = pathEnvironment
    .split(pathDelimiter)
    .filter((entry) => entry !== '')
    .find((entry) => isExecutable(join(entry, PYTHON)));
  return folder === undefined ? SYSTEM_PYTHON : join(folder, PYTHON);
};

/** Whether a process with this pid exists. A process of another user exists too: the signal is refused, not found missing. */
export const isPidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
};
