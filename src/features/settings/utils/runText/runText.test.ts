import { describe, expect, it } from 'vitest';
import { makeRunRecord } from '@/test/dayFixture';
import type { RunStatus } from '@/core/schemas/runSchema';
import { RUN_OUTCOME_LABELS } from '@/features/settings/constants';
import {
  describeRunState,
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

  it('says when no run has been recorded', () => {
    expect(describeRunState(statusOf({ runs: [], state: 'none' }))).toBe(
      'No run has been recorded yet.',
    );
  });

  it('tells how long a run has been going on', () => {
    const running = makeRunRecord({
      started_at: '2026-12-16T13:58:40+01:00',
      pid: 1,
      ended_at: '',
      outcome: 'running',
      detail: '',
    });
    expect(describeRunState(statusOf({ runs: [running], state: 'running' }))).toBe(
      'Running since 13:58, 1 min 20 s so far.',
    );
  });

  it('tells when a run finished, how long it took and what it found', () => {
    const finished = makeRunRecord({
      started_at: '2026-12-16T13:54:10+01:00',
      ended_at: '2026-12-16T13:56:02+01:00',
      detail: 'No new matches. 668 new postings checked.',
    });
    expect(describeRunState(statusOf({ runs: [finished], state: 'ok' }))).toBe(
      'Finished today at 13:56, after 1 min 52 s: No new matches. 668 new postings checked.',
    );

    const found = makeRunRecord({ detail: '3 new matches and 2 with no stated salary' });
    expect(describeRunState(statusOf({ runs: [found], state: 'ok' }))).toBe(
      'Finished yesterday at 13:56, after 1 min 52 s: 3 new matches and 2 with no stated salary.',
    );
  });

  it('says the time was not recorded for a run that ended without one', () => {
    const finished = makeRunRecord({ ended_at: '', detail: '2 new matches' });
    const failed = makeRunRecord({ outcome: 'failed', ended_at: '', detail: 'no boards' });

    expect(formatRunMoment('', now)).toBe('at a time that was not recorded');
    expect(describeRunState(statusOf({ runs: [finished], state: 'ok' }))).toBe(
      'Finished at a time that was not recorded: 2 new matches.',
    );
    expect(describeRunState(statusOf({ runs: [failed], state: 'failed' }))).toBe(
      'Failed at a time that was not recorded: no boards. Nothing was changed.',
    );
  });

  it('tells why a run failed, and that it changed nothing', () => {
    const failed = makeRunRecord({
      outcome: 'failed',
      detail: 'every board is switched off in disabled_boards',
    });
    expect(describeRunState(statusOf({ runs: [failed], state: 'failed' }))).toBe(
      'Failed yesterday at 13:56: every board is switched off in disabled_boards. Nothing was changed.',
    );
  });

  it('tells that a run did not finish, and why when it is known', () => {
    const closed = makeRunRecord({ outcome: 'interrupted', detail: 'stopped from the keyboard' });
    expect(describeRunState(statusOf({ runs: [closed], state: 'interrupted' }))).toBe(
      'The run started yesterday at 13:54 did not finish: stopped from the keyboard.',
    );
    const open = makeRunRecord({ ended_at: '', outcome: 'running', detail: '' });
    expect(describeRunState(statusOf({ runs: [open], state: 'interrupted' }))).toBe(
      'The run started yesterday at 13:54 did not finish.',
    );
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
      },
      {
        key: '2026-12-14T09:00:00+01:00 7',
        when: '2 days ago at 09:00',
        outcome: 'failed',
        detail: 'why',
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
      action: { label: 'See Inbox', href: '/' },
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
