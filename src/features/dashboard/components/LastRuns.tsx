import { ROUTES } from '@/core/constants/routes';
import { RUN_OUTCOME_LABELS } from '@/features/dashboard/constants';
import type { RunHistoryRow } from '@/features/dashboard/utils/runText';
import { RunStateIcon } from './RunStateIcon';

interface LastRunsProps {
  rows: readonly RunHistoryRow[];
  latestDate: string | undefined;
}

export const LastRuns = ({ rows, latestDate }: LastRunsProps) => (
  <div className="last-runs">
    <div className="last-runs-head">
      <h3 className="last-runs-title">Last runs</h3>
      {latestDate !== undefined && (
        <a className="last-runs-report" href={ROUTES.day(latestDate)}>
          Latest report
        </a>
      )}
    </div>
    {rows.length === 0 ? (
      <p className="section-note">No run has been recorded yet. Run now records the first day.</p>
    ) : (
      <ul className="last-runs-list">
        {rows.map(({ key, outcome, when, detail, tooltip }) => (
          <li
            key={key}
            className="last-runs-row"
            tabIndex={0}
            data-tooltip={tooltip}
            data-tooltip-plain=""
          >
            <span className="last-runs-state">
              <RunStateIcon state={outcome} />
              <span>{RUN_OUTCOME_LABELS[outcome]}</span>
            </span>
            <span className="last-runs-when">{when}</span>
            <span className="last-runs-detail">{detail}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
);
