import { execFile } from 'node:child_process';
import { accessSync, constants as fsConstants } from 'node:fs';
import { delimiter as pathDelimiter, join } from 'node:path';

const COMMAND_TIMEOUT_MS = 10000;
const PYTHON = 'python3';
/** The interpreter every Mac has, for a PATH that holds no python3. find_jobs.py needs nothing but the standard library. */
const SYSTEM_PYTHON = '/usr/bin/python3';
/** The status of a command that could not be run to the end, such as a program that does not exist. */
export const NOT_STARTED_STATUS = -1;

export interface CommandResult {
  /** The exit code, or -1 when the command could not be run to the end. */
  status: number;
  stdout: string;
  stderr: string;
  /** What went wrong, in the words of the command where it said something; empty when all went well. */
  message: string;
}

export type CommandRunner = (command: string, args: readonly string[]) => Promise<CommandResult>;

const lastLine = (text: string): string => text.trimEnd().split('\n').at(-1)?.trim() ?? '';

/** Runs one command to the end and never throws. */
export const runCommand: CommandRunner = (command, args) =>
  new Promise((resolve) => {
    execFile(command, [...args], { timeout: COMMAND_TIMEOUT_MS }, (error, stdout, stderr) => {
      if (error === null) {
        resolve({ status: 0, stdout: String(stdout), stderr: String(stderr), message: '' });
        return;
      }
      resolve({
        status: typeof error.code === 'number' ? error.code : NOT_STARTED_STATUS,
        stdout: String(stdout),
        stderr: String(stderr),
        message: lastLine(String(stderr)) || error.message,
      });
    });
  });

const isExecutable = (file: string): boolean => {
  try {
    accessSync(file, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
};

/** The python3 a terminal on this Mac runs: the first one on the PATH, else the interpreter every Mac has. launchd needs it by absolute path. */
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
