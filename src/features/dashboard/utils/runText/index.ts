import type { SnackbarMessage } from '@/core/schemas/snackbarSchema';
import { ROUTES } from '@/core/constants/routes';
import type { RunOutcome, RunRecord, RunState, RunStatus } from '@/core/schemas/runSchema';
import { calendarDaysSince, formatTimeAgo } from '@/core/utils/formatDate';
import { RUN_OUTCOME_LABELS } from '@/features/dashboard/constants';

export interface RunHistoryRow {
  readonly key: string;
  readonly when: string;
  readonly outcome: RunOutcome;
  readonly detail: string;
  readonly tooltip: string;
}

const clock = (moment: string): string =>
  new Date(moment).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const isMoment = (moment: string): boolean => !Number.isNaN(Date.parse(moment));

/** A record may lack the time, which the database allows. */
export const formatRunMoment = (moment: string, now: Date): string =>
  isMoment(moment)
    ? `${formatTimeAgo(calendarDaysSince(moment, now))} at ${clock(moment)}`
    : 'at a time that was not recorded';

export const formatDuration = (milliseconds: number): string => {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0) return `${seconds} s`;
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
};

const sentence = (detail: string): string =>
  detail === '' || detail.endsWith('.') ? detail : `${detail}.`;

export const runEndedNotice = (
  status: RunStatus,
  onRunAgain: () => void,
): SnackbarMessage | null => {
  const run = status.runs[0];
  const detail = run === undefined ? '' : sentence(run.detail);
  switch (status.state) {
    case 'none':
    case 'running':
      return null;
    case 'ok':
      return {
        kind: 'success',
        title: 'Run finished',
        text: detail === '' ? 'It ended without a report.' : detail,
        action: { label: 'Show new roles', href: ROUTES.dashboard },
      };
    case 'failed':
      return {
        kind: 'danger',
        title: 'Run failed',
        text: detail === '' ? 'Nothing was changed.' : `${detail} Nothing was changed.`,
        action: { label: 'Run again', onSelect: onRunAgain },
      };
    case 'interrupted':
      return {
        kind: 'warning',
        title: 'Run interrupted',
        text: detail === '' ? 'The run did not finish.' : `The run did not finish: ${detail}`,
      };
    default: {
      const unhandled: never = status.state;
      throw new Error(`Unknown run state: ${unhandled}`);
    }
  }
};

export const describeRunning = (run: RunRecord, now: Date): string =>
  `Running since ${clock(run.started_at)}, ${formatDuration(now.getTime() - Date.parse(run.started_at))} so far.`;

const shownOutcome = (run: RunRecord, state: RunState, isNewest: boolean): RunOutcome => {
  if (!isNewest || state === 'none') return run.outcome;
  return state;
};

const TOOLTIP_ROW_SEPARATOR = '|';

export const toRunHistory = (status: RunStatus): readonly RunHistoryRow[] => {
  const now = new Date(status.now);
  return status.runs.map((run, index) => {
    const when = formatRunMoment(run.started_at, now);
    const outcome = shownOutcome(run, status.state, index === 0);
    const detail = sentence(run.detail);
    const heading = `${RUN_OUTCOME_LABELS[outcome]} ${when}`;
    return {
      key: `${run.started_at} ${run.pid}`,
      when,
      outcome,
      detail,
      tooltip: detail === '' ? heading : `${heading}${TOOLTIP_ROW_SEPARATOR}${detail}`,
    };
  });
};

export const runButtonLabel = (state: RunState, isStarting: boolean): string => {
  if (state === 'running') return 'Running…';
  return isStarting ? 'Starting…' : 'Run now';
};
