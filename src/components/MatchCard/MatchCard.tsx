import type { Status } from '@/core/constants/applicationStatuses';
import type { Application } from '@/core/schemas/applicationSchema';
import type { Match } from '@/core/schemas/daySchema';
import { formatLongDate } from '@/core/utils/formatDate';
import { formatCvMatch, formatSalary, formatWorkMode } from '@/core/utils/formatRole';
import { JobLinkList } from '@/components/JobLinks/JobLinkList';
import { StatusControl } from './StatusControl';
import './match-card.css';

interface MatchCardProps {
  match: Match;
  application: Application | undefined;
  isSaving: boolean;
  errorMessage: string;
  onStatusChange: (status: Status | null) => void;
  onNoteSave: (note: string) => Promise<boolean>;
}

/** One listed role: what it is, where it was found, and its status and note. */
export const MatchCard = ({
  match,
  application,
  isSaving,
  errorMessage,
  onStatusChange,
  onNoteSave,
}: MatchCardProps) => {
  const { title, company, notes, links, posted_on: postedOn } = match;
  return (
    <article className="match-card">
      <div>
        <div className="match-card-head">
          <span className="match-card-title">{title}</span>
          <span className="match-card-company">{company}</span>
        </div>
        <ul className="match-card-facts">
          <li>{links.map(([board]) => board).join(', ')}</li>
          <li>{formatWorkMode(match.work_mode, match.cities)}</li>
          <li>{formatSalary(match.contracts)}</li>
          {postedOn !== null && <li>posted {formatLongDate(postedOn)}</li>}
          <li>CV match {formatCvMatch(match)}</li>
          {notes.map((note, index) => (
            <li key={`${index}:${note}`}>{note}</li>
          ))}
        </ul>
      </div>
      <div>
        <JobLinkList links={links} />
        <StatusControl
          roleTitle={title}
          application={application}
          isSaving={isSaving}
          errorMessage={errorMessage}
          onStatusChange={onStatusChange}
          onNoteSave={onNoteSave}
        />
      </div>
    </article>
  );
};
