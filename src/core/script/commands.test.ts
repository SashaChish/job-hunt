import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NOT_STARTED_STATUS, isPidAlive, resolvePythonPath, runCommand } from './commands';

describe('runCommand', () => {
  it('gives the output and the exit code of a command', async () => {
    expect(await runCommand('/bin/sh', ['-c', 'echo out; echo err >&2; exit 3'])).toEqual({
      status: 3,
      stdout: 'out\n',
      stderr: 'err\n',
      message: 'err',
    });
  });

  it('reports a command that went well without a message', async () => {
    expect(await runCommand('/usr/bin/true', [])).toEqual({ status: 0, stdout: '', stderr: '', message: '' });
  });

  it('names the command when it fails and prints nothing', async () => {
    const result = await runCommand('/usr/bin/false', []);
    expect(result.status).toBe(1);
    expect(result.message).not.toBe('');
  });

  it('reports a program that does not exist instead of throwing', async () => {
    const result = await runCommand('/nonexistent/program', []);
    expect(result.status).toBe(NOT_STARTED_STATUS);
    expect(result.message).not.toBe('');
  });
});

describe('resolvePythonPath', () => {
  let folder: string;

  const addPython = (dir: string, mode: number): string => {
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'python3');
    writeFileSync(file, '');
    chmodSync(file, mode);
    return file;
  };

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'python-'));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('takes the first python3 on the PATH', () => {
    const first = addPython(join(folder, 'first'), 0o755);
    const second = addPython(join(folder, 'second'), 0o755);
    expect(resolvePythonPath(`${join(folder, 'first')}:${join(folder, 'second')}:/usr/bin`)).toBe(first);
    expect(resolvePythonPath(`${join(folder, 'second')}:/usr/bin`)).toBe(second);
  });

  it('skips a python3 that cannot be run, and an empty PATH entry', () => {
    addPython(join(folder, 'locked'), 0o644);
    expect(resolvePythonPath(`${join(folder, 'locked')}::/usr/bin`)).toBe('/usr/bin/python3');
  });

  it('falls back to the interpreter every Mac has', () => {
    expect(resolvePythonPath('')).toBe('/usr/bin/python3');
    expect(resolvePythonPath('/nonexistent')).toBe('/usr/bin/python3');
  });
});

describe('isPidAlive', () => {
  it('sees this process, and no process with a pid macOS never hands out', () => {
    expect(isPidAlive(process.pid)).toBe(true);
    expect(isPidAlive(999_999)).toBe(false);
  });
});
