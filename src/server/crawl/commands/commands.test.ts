import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { elapsedSeconds, processStartedAt, resolvePythonPath } from './index';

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
    expect(resolvePythonPath(`${join(folder, 'first')}:${join(folder, 'second')}:/usr/bin`)).toBe(
      first,
    );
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

describe('processStartedAt', () => {
  it('dates this process from when it started, and finds no process with a pid macOS never hands out', () => {
    const now = new Date();
    const started = processStartedAt(process.pid, now);

    expect(started).not.toBeNull();
    const startedMs = now.getTime() - process.uptime() * 1000;
    expect(Math.abs((started?.getTime() ?? 0) - startedMs)).toBeLessThan(3000);
    expect(processStartedAt(999_999)).toBeNull();
  });
});

describe('elapsedSeconds', () => {
  it('reads the spans ps gives', () => {
    expect(elapsedSeconds('00:07')).toBe(7);
    expect(elapsedSeconds(' 12:34\n')).toBe(754);
    expect(elapsedSeconds('01:00:00')).toBe(3600);
    expect(elapsedSeconds('2-03:04:05')).toBe(183_845);
    expect(elapsedSeconds('')).toBeNull();
  });
});
