import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeRunRecord } from '@/core/schemas/dayFixture';
import { readRunsFile } from './runsFile';

describe('runs file', () => {
  let folder: string;
  let file: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'runs-'));
    file = join(folder, 'state', 'runs.json');
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('is empty before the first run was recorded', () => {
    expect(readRunsFile(file)).toEqual({ runs: [], problem: null });
  });

  it('reads the records oldest first', () => {
    mkdirSync(join(folder, 'state'));
    const older = makeRunRecord({ started_at: '2026-12-14T09:00:00+01:00', detail: '1 new match and 0 with no stated salary' });
    const newer = makeRunRecord({ started_at: '2026-12-15T13:54:10+01:00' });
    writeFileSync(file, JSON.stringify([older, newer]));

    expect(readRunsFile(file)).toEqual({ runs: [older, newer], problem: null });
  });

  it('reads a record that is still open, and one that never learned when it ended', () => {
    mkdirSync(join(folder, 'state'));
    const open = makeRunRecord({ ended_at: '', outcome: 'running', detail: '' });
    const interrupted = makeRunRecord({ ended_at: '', outcome: 'interrupted' });
    writeFileSync(file, JSON.stringify([open, interrupted]));

    expect(readRunsFile(file).runs).toEqual([open, interrupted]);
  });

  it('reports a damaged file and shows no records from it', () => {
    mkdirSync(join(folder, 'state'));
    writeFileSync(file, JSON.stringify([makeRunRecord({ pid: 0 })]));

    const { runs, problem } = readRunsFile(file);
    expect(runs).toEqual([]);
    expect(problem).toContain('state/runs.json is not in the expected shape');
  });
});
