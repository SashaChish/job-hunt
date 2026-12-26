import { Button } from '@/components/Button/Button';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import { ROUTES } from '@/core/constants/routes';
import type { RunStatus } from '@/core/schemas/runSchema';
import { RunStateIcon } from './RunStateIcon';
import { RUN_OUTCOME_LABELS } from '@/features/settings/constants';
import { describeRunState, runButtonLabel, toRunHistory } from '@/features/settings/utils/runText';
import { useRunStatus } from '@/features/settings/hooks/useRunStatus';
import '@/features/settings/styles/settings-board.css';

interface RunControlProps {
  initialStatus: RunStatus;
}

export const RunControl = ({ initialStatus }: RunControlProps) => {
  const { status, isStarting, errorMessage, start } = useRunStatus(initialStatus);
  const isBusy = isStarting || status.state === 'running';
  const history = toRunHistory(status);

  return (
    <section className="card settings-board" aria-busy={isBusy}>
      <h2>Run</h2>
      <div className="settings-run">
        <Button type="button" isDisabled={isBusy} onClick={() => void start()}>
          {runButtonLabel(status.state, isStarting)}
        </Button>
        <span className="settings-state" data-state={status.state}>
          <RunStateIcon state={status.state} />
          <span>{describeRunState(status)}</span>
        </span>
      </div>
      {status.state === 'ok' && (
        <p className="section-note">
          <a href={ROUTES.inbox}>See the result on the Inbox page</a>
        </p>
      )}
      {status.problem !== null && (
        <ErrorNotice
          text={`${status.problem} The latest runs cannot be shown until they are in order again.`}
        />
      )}
      {errorMessage !== '' && <ErrorNotice text={errorMessage} />}
      {history.length > 0 && (
        <>
          <h3 className="settings-subheading">Last runs</h3>
          <ul className="settings-history">
            {history.map((run) => (
              <li key={run.key}>
                <span className="settings-state" data-state={run.outcome}>
                  <RunStateIcon state={run.outcome} />
                  <span>{RUN_OUTCOME_LABELS[run.outcome]}</span>
                </span>
                <span>
                  <span className="settings-history-detail">{run.when}</span>
                  {run.detail !== '' && ` ${run.detail.replace(/\.$/, '')}.`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
