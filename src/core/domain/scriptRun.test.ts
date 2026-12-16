import { describe, expect, it } from 'vitest';
import { RECENT_RUNS_SHOWN } from '@/core/constants/limits';
import { makeRunRecord } from '@/core/schemas/dayFixture';
import { runStateOf, toRunStatus } from './scriptRun';

const NOW = new Date('2026-12-15T14:00:00+01:00');
const alive = () => true;
const dead = () => false;

describe('runStateOf', () => {
  it('is none without a record', () => {
    expect(runStateOf(null, { now: NOW, isAlive: alive })).toBe('none');
  });

  it('passes a finished record through', () => {
    expect(runStateOf(makeRunRecord({ outcome: 'ok' }), { now: NOW, isAlive: dead })).toBe('ok');
    expect(runStateOf(makeRunRecord({ outcome: 'failed' }), { now: NOW, isAlive: dead })).toBe('failed');
    expect(runStateOf(makeRunRecord({ outcome: 'interrupted' }), { now: NOW, isAlive: alive })).toBe('interrupted');
  });

  it('keeps an open record running while its process exists and the run is young', () => {
    const open = makeRunRecord({ started_at: '2026-12-15T13:59:30+01:00', ended_at: '', outcome: 'running', detail: '' });
    expect(runStateOf(open, { now: NOW, isAlive: alive })).toBe('running');
  });

  it('counts an open record as interrupted when its process is gone', () => {
    const open = makeRunRecord({ started_at: '2026-12-15T13:59:30+01:00', ended_at: '', outcome: 'running', detail: '' });
    expect(runStateOf(open, { now: NOW, isAlive: dead })).toBe('interrupted');
  });

  it('counts an open record as interrupted when it has lasted an hour, even if the pid exists', () => {
    const stale = makeRunRecord({ started_at: '2026-12-15T12:59:59+01:00', ended_at: '', outcome: 'running', detail: '' });
    expect(runStateOf(stale, { now: NOW, isAlive: alive })).toBe('interrupted');
  });
});

describe('toRunStatus', () => {
  it('is empty and none without records', () => {
    expect(toRunStatus({ runs: [], problem: null }, { now: NOW, isAlive: alive })).toEqual({ runs: [], state: 'none', problem: null, now: NOW.toISOString() });
  });

  it('shows the newest records first and the state of the newest', () => {
    const older = makeRunRecord({ started_at: '2026-12-14T09:00:00+01:00' });
    const newer = makeRunRecord({ started_at: '2026-12-15T13:54:10+01:00', outcome: 'failed', detail: 'every board is switched off' });

    const status = toRunStatus({ runs: [older, newer], problem: null }, { now: NOW, isAlive: alive });

    expect(status.runs).toEqual([newer, older]);
    expect(status.state).toBe('failed');
  });

  it('shows no more than the newest few', () => {
    const runs = Array.from({ length: RECENT_RUNS_SHOWN + 3 }, (_, index) => makeRunRecord({ pid: index + 1 }));
    expect(toRunStatus({ runs, problem: null }, { now: NOW, isAlive: alive }).runs).toHaveLength(RECENT_RUNS_SHOWN);
  });

  it('passes the problem of the file on', () => {
    expect(toRunStatus({ runs: [], problem: 'state/runs.json is not in the expected shape' }, { now: NOW, isAlive: alive }).problem).toBe('state/runs.json is not in the expected shape');
  });
});
