import type { SnackbarMessage } from '@/core/schemas/snackbarSchema';
import { ROUTES } from '@/core/constants/routes';
import type { RunOutcome, RunRecord, RunState, RunStatus } from '@/core/schemas/runSchema';
import { calendarDaysSince, formatTimeAgo } from '@/core/utils/formatDate';

export interface RunHistoryRow {
  readonly key: string;
  readonly when: string;
  readonly outcome: RunOutcome;
  readonly detail: string;
}

const clock = (moment: string): string =>
  new Date(moment).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const isMoment = (moment: string): boolean => !Number.isNaN(Date.parse(moment));

/** "today at 13:56", "yesterday at 09:00", "3 days ago at 09:00". A record may lack the time, which the database allows. */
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

/** The Snackbar for a run that ended while the page was following it. Null for a state that is not an ending. */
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
        action: { label: 'See Inbox', href: ROUTES.inbox },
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

/** One line on how the latest run went. */
export const describeRunState = (status: RunStatus): string => {
  const run = status.runs[0];
  if (run === undefined) return 'No run has been recorded yet.';
  const now = new Date(status.now);
  const startedAt = new Date(run.started_at).getTime();
  switch (status.state) {
    case 'none':
      return 'No run has been recorded yet.';
    case 'running':
      return `Running since ${clock(run.started_at)}, ${formatDuration(now.getTime() - startedAt)} so far.`;
    case 'ok': {
      const duration = isMoment(run.ended_at)
        ? `, after ${formatDuration(Date.parse(run.ended_at) - startedAt)}`
        : '';
      return `Finished ${formatRunMoment(run.ended_at, now)}${duration}: ${sentence(run.detail)}`;
    }
    case 'failed':
      return `Failed ${formatRunMoment(run.ended_at, now)}: ${sentence(run.detail)} Nothing was changed.`;
    case 'interrupted':
      return `The run started ${formatRunMoment(run.started_at, now)} did not finish${run.detail === '' ? '.' : `: ${sentence(run.detail)}`}`;
    default: {
      const unhandled: never = status.state;
      throw new Error(`Unknown run state: ${unhandled}`);
    }
  }
};

/** The newest run shows the state the page derived for it; an older one shows what the script recorded. */
const shownOutcome = (run: RunRecord, state: RunState, isNewest: boolean): RunOutcome => {
  if (!isNewest || state === 'none') return run.outcome;
  return state;
};

/** The latest runs for the list, newest first. */
export const toRunHistory = (status: RunStatus): readonly RunHistoryRow[] => {
  const now = new Date(status.now);
  return status.runs.map((run, index) => ({
    key: `${run.started_at} ${run.pid}`,
    when: formatRunMoment(run.started_at, now),
    outcome: shownOutcome(run, status.state, index === 0),
    detail: run.detail,
  }));
};

export const runButtonLabel = (state: RunState, isStarting: boolean): string => {
  if (state === 'running') return 'Running…';
  return isStarting ? 'Starting…' : 'Run now';
};
