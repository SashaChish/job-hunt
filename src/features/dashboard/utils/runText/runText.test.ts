import { describe, expect, it } from 'vitest';
import { makeRunRecord } from '@/test/dayFixture';
import type { RunStatus } from '@/core/schemas/runSchema';
import { RUN_OUTCOME_LABELS } from '@/features/dashboard/constants';
import {
  describeRunning,
  formatDuration,
  formatRunMoment,
  runButtonLabel,
  runEndedNotice,
  toRunHistory,
} from './index';

const NOW = '2026-12-16T14:00:00+01:00';
const now = new Date(NOW);
const runAgain = (): void => undefined;

const statusOf = (overrides: Partial<RunStatus> = {}): RunStatus => ({
  runs: [makeRunRecord()],
  state: 'ok',
  problem: null,
  now: NOW,
  ...overrides,
});

describe('run text', () => {
  it('names a moment relative to now', () => {
    expect(formatRunMoment('2026-12-16T13:56:02+01:00', now)).toBe('today at 13:56');
    expect(formatRunMoment('2026-12-15T09:05:00+01:00', now)).toBe('yesterday at 09:05');
    expect(formatRunMoment('2026-12-13T09:05:00+01:00', now)).toBe('3 days ago at 09:05');
    expect(formatRunMoment('2026-12-14T09:00:00+01:00', now)).toBe('2 days ago at 09:00');
  });

  it('gives a duration in seconds, or in minutes and seconds', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(41_000)).toBe('41 s');
    expect(formatDuration(130_000)).toBe('2 min 10 s');
    expect(formatDuration(120_000)).toBe('2 min');
    expect(formatDuration(-5_000)).toBe('0 s');
  });

  it('tells how long a run has been going on', () => {
    const running = makeRunRecord({
      started_at: '2026-12-16T13:58:40+01:00',
      pid: 1,
      ended_at: '',
      outcome: 'running',
      detail: '',
    });
    expect(describeRunning(running, now)).toBe('Running since 13:58, 1 min 20 s so far.');
  });

  it('says the time was not recorded for a run that ended without one', () => {
    expect(formatRunMoment('', now)).toBe('at a time that was not recorded');
  });

  it('names the button after what is going on', () => {
    expect(runButtonLabel('none', false)).toBe('Run now');
    expect(runButtonLabel('ok', false)).toBe('Run now');
    expect(runButtonLabel('none', true)).toBe('Starting…');
    expect(runButtonLabel('running', true)).toBe('Running…');
  });

  it('lists the runs with a stable key, and shows the newest with the state the page derived for it', () => {
    const older = makeRunRecord({
      started_at: '2026-12-14T09:00:00+01:00',
      pid: 7,
      outcome: 'failed',
      detail: 'why',
    });
    const newest = makeRunRecord({ ended_at: '', outcome: 'running', detail: '' });

    const rows = toRunHistory(statusOf({ runs: [newest, older], state: 'interrupted' }));

    expect(rows).toEqual([
      {
        key: '2026-12-15T13:54:10+01:00 4242',
        when: 'yesterday at 13:54',
        outcome: 'interrupted',
        detail: '',
        tooltip: 'Did not finish yesterday at 13:54',
      },
      {
        key: '2026-12-14T09:00:00+01:00 7',
        when: '2 days ago at 09:00',
        outcome: 'failed',
        detail: 'why.',
        tooltip: 'Failed 2 days ago at 09:00|why.',
      },
    ]);
    expect(new Set(rows.map(({ key }) => key)).size).toBe(rows.length);
    expect(Object.keys(RUN_OUTCOME_LABELS)).toEqual(['running', 'ok', 'failed', 'interrupted']);
  });

  it('announces a run that ended while the page followed it, by how it ended', () => {
    expect(runEndedNotice(statusOf(), runAgain)).toEqual({
      kind: 'success',
      title: 'Run finished',
      text: 'No new matches. 668 new postings checked.',
      action: { label: 'Show new roles', href: '/' },
    });

    const failed = makeRunRecord({ outcome: 'failed', detail: 'every board is switched off' });
    expect(runEndedNotice(statusOf({ runs: [failed], state: 'failed' }), runAgain)).toEqual({
      kind: 'danger',
      title: 'Run failed',
      text: 'every board is switched off. Nothing was changed.',
      action: { label: 'Run again', onSelect: runAgain },
    });

    const interrupted = makeRunRecord({ ended_at: '', outcome: 'interrupted', detail: '' });
    expect(
      runEndedNotice(statusOf({ runs: [interrupted], state: 'interrupted' }), runAgain),
    ).toEqual({
      kind: 'warning',
      title: 'Run interrupted',
      text: 'The run did not finish.',
    });
  });

  it('announces nothing while no run has ended', () => {
    expect(runEndedNotice(statusOf({ state: 'running' }), runAgain)).toBeNull();
    expect(runEndedNotice(statusOf({ runs: [], state: 'none' }), runAgain)).toBeNull();
  });
});
