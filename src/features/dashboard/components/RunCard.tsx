import { Button } from '@/components/Button/Button';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import { WarningIcon } from '@/components/WarningIcon/WarningIcon';
import { ROUTES } from '@/core/constants/routes';
import type { DayHead } from '@/core/schemas/daySchema';
import type { RunStatus, ScheduleState } from '@/core/schemas/runSchema';
import { useRunStatus } from '@/features/dashboard/hooks/useRunStatus';
import { describeNextRun } from '@/features/dashboard/utils/nextRun';
import { describeRunning, runButtonLabel, toRunHistory } from '@/features/dashboard/utils/runText';
import { LastRuns } from './LastRuns';
import { RunStateIcon } from './RunStateIcon';
import '@/features/dashboard/styles/run-card.css';

interface RunStateLineProps {
  status: RunStatus;
  schedule: ScheduleState;
}

const RunStateLine = ({ status, schedule }: RunStateLineProps) => {
  const newest = status.runs[0];
  const now = new Date(status.now);
  if (status.state === 'running' && newest !== undefined)
    return (
      <span className="run-card-state">
        <RunStateIcon state="running" />
        <span>{describeRunning(newest, now)}</span>
      </span>
    );
  if (!schedule.isEnabled)
    return (
      <span className="run-card-next">
        No daily run · <a href={ROUTES.settings}>Set one</a>
      </span>
    );
  return (
    <span className="run-card-next">
      Next run {describeNextRun(schedule, now)} · <a href={ROUTES.settings}>Change</a>
    </span>
  );
};

interface RunCardProps {
  initialStatus: RunStatus;
  schedule: ScheduleState;
  unreadBoards: DayHead['unread'];
  latestDate: string | undefined;
}

export const RunCard = ({ initialStatus, schedule, unreadBoards, latestDate }: RunCardProps) => {
  const { status, isStarting, errorMessage, start } = useRunStatus(initialStatus);
  const isBusy = isStarting || status.state === 'running';
  const isRunOfThePage = status.runs[0]?.started_at === initialStatus.runs[0]?.started_at;
  const shouldShowUnread = isRunOfThePage && unreadBoards.length > 0;

  return (
    <section className="card run-card" aria-busy={isBusy}>
      <h2>Run</h2>
      <div className="run-card-action">
        <Button type="button" isDisabled={isBusy} onClick={() => void start()}>
          {runButtonLabel(status.state, isStarting)}
        </Button>
        <RunStateLine status={status} schedule={schedule} />
      </div>
      {shouldShowUnread && (
        <p className="notice run-card-unread">
          <WarningIcon />
          <span>
            Could not read in the last run:{' '}
            {unreadBoards.map(({ board, reason }) => `${board}: ${reason}`).join('; ')}.
          </span>
        </p>
      )}
      {status.problem !== null && (
        <ErrorNotice
          text={`${status.problem} The latest runs cannot be shown until they are in order again.`}
        />
      )}
      {errorMessage !== '' && <ErrorNotice text={errorMessage} />}
      <LastRuns rows={toRunHistory(status)} latestDate={latestDate} />
    </section>
  );
};
