import { describe, expect, it } from 'vitest';
import { makeRunRecord } from '@/test/dayFixture';
import { isRunGoingOn, runStateOf, toRunStatus } from './index';

const NOW = new Date('2026-12-15T14:00:00+01:00');
const OPENED_AT = '2026-12-15T13:59:30+01:00';
/** A process that started when the record was opened. */
const startedWithRun = () => new Date(OPENED_AT);
const gone = () => null;
const context = { now: NOW, processStartedAt: startedWithRun };

const openRecord = makeRunRecord({
  started_at: OPENED_AT,
  ended_at: '',
  outcome: 'running',
  detail: '',
});

describe('runStateOf', () => {
  it('is none without a record', () => {
    expect(runStateOf(null, context)).toBe('none');
  });

  it('passes a finished record through', () => {
    expect(runStateOf(makeRunRecord({ outcome: 'ok' }), { now: NOW, processStartedAt: gone })).toBe(
      'ok',
    );
    expect(
      runStateOf(makeRunRecord({ outcome: 'failed' }), { now: NOW, processStartedAt: gone }),
    ).toBe('failed');
    expect(runStateOf(makeRunRecord({ outcome: 'interrupted' }), context)).toBe('interrupted');
  });

  it('keeps an open record running while the process it started exists, however long it lasts', () => {
    expect(runStateOf(openRecord, context)).toBe('running');
    expect(
      runStateOf(openRecord, {
        now: new Date('2026-12-15T17:00:00+01:00'),
        processStartedAt: startedWithRun,
      }),
    ).toBe('running');
  });

  it('counts an open record as interrupted when its process is gone', () => {
    expect(runStateOf(openRecord, { now: NOW, processStartedAt: gone })).toBe('interrupted');
  });

  it('counts an open record as interrupted when a later process has its pid', () => {
    const later = () => new Date('2026-12-15T14:01:00+01:00');

    expect(
      runStateOf(openRecord, {
        now: new Date('2026-12-15T14:05:00+01:00'),
        processStartedAt: later,
      }),
    ).toBe('interrupted');
  });
});

describe('isRunGoingOn', () => {
  it('waits for a record whose process the dashboard is still starting, for as long as a start may take', () => {
    expect(isRunGoingOn({ pid: null, started_at: '2026-12-15T13:59:55+01:00' }, context)).toBe(
      true,
    );
    expect(isRunGoingOn({ pid: null, started_at: '2026-12-15T13:58:00+01:00' }, context)).toBe(
      false,
    );
  });
});

describe('toRunStatus', () => {
  it('is empty and none without records', () => {
    expect(toRunStatus({ runs: [], problem: null }, context)).toEqual({
      runs: [],
      state: 'none',
      problem: null,
      now: NOW.toISOString(),
    });
  });

  it('shows the records as they were read, newest first, and the state of the newest', () => {
    const older = makeRunRecord({ started_at: '2026-12-14T09:00:00+01:00' });
    const newer = makeRunRecord({
      started_at: '2026-12-15T13:54:10+01:00',
      outcome: 'failed',
      detail: 'every board is switched off',
    });

    const status = toRunStatus({ runs: [newer, older], problem: null }, context);

    expect(status.runs).toEqual([newer, older]);
    expect(status.state).toBe('failed');
  });

  it('passes the problem of the records on', () => {
    expect(
      toRunStatus({ runs: [], problem: 'The run records are not in the expected shape' }, context)
        .problem,
    ).toBe('The run records are not in the expected shape');
  });
});
