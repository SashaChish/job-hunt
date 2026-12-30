import { useId, useState } from 'react';
import { ROUTES } from '@/core/constants/routes';
import { RUN_OUTCOME_LABELS } from '@/features/dashboard/constants';
import type { RunHistoryRow } from '@/features/dashboard/utils/runText';
import { RunStateIcon } from './RunStateIcon';

const ChevronIcon = () => (
  <svg
    className="last-runs-chevron"
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3.5 5.5 7 9l3.5-3.5" />
  </svg>
);

interface LastRunsRowProps {
  row: RunHistoryRow;
}

const LastRunsRow = ({ row }: LastRunsRowProps) => {
  const { outcome, when, detail } = row;
  const [isOpen, setIsOpen] = useState(false);
  const detailId = useId();

  return (
    <li className="last-runs-row">
      <RunStateIcon state={outcome} />
      <span>{RUN_OUTCOME_LABELS[outcome]}</span>
      <span className="last-runs-when">{when}</span>
      {detail !== '' && (
        <>
          <button
            type="button"
            className="last-runs-toggle"
            aria-expanded={isOpen}
            aria-controls={detailId}
            aria-label={`Details of the run ${when}`}
            onClick={() => setIsOpen((wasOpen) => !wasOpen)}
          >
            Details
            <ChevronIcon />
          </button>
          <p className="last-runs-detail" id={detailId} hidden={!isOpen}>
            {detail}
          </p>
        </>
      )}
    </li>
  );
};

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
        {rows.map((row) => (
          <LastRunsRow key={row.key} row={row} />
        ))}
      </ul>
    )}
  </div>
);
