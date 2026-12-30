import type { Status } from '@/core/constants/statuses';
import type { RoleStatus } from '@/core/schemas/roleStatus';
import type { Match } from '@/core/schemas/daySchema';
import { matchFacts } from '@/core/utils/formatRole';
import { JobLinkList } from '@/components/JobLinks/JobLinkList';
import { StatusControl } from './StatusControl';
import './match-card.css';

interface MatchCardProps {
  roleKey: string;
  match: Match;
  roleStatus: RoleStatus | undefined;
  isSaving: boolean;
  errorMessage: string;
  onStatusChange: (status: Status | null) => void;
  onNoteSave: (note: string) => Promise<boolean>;
}

export const MatchCard = ({
  roleKey,
  match,
  roleStatus,
  isSaving,
  errorMessage,
  onStatusChange,
  onNoteSave,
}: MatchCardProps) => {
  const { title, company, links } = match;
  return (
    <article className="match-card" data-role-key={roleKey}>
      <div className="match-card-head">
        <span className="match-card-title">{title}</span>
        <span className="match-card-company">{company}</span>
      </div>
      <ul className="match-card-facts">
        {matchFacts(match).map((fact, index) => (
          <li key={`${index}:${fact}`}>{fact}</li>
        ))}
      </ul>
      <div className="match-card-actions">
        <StatusControl
          roleTitle={title}
          roleStatus={roleStatus}
          isSaving={isSaving}
          errorMessage={errorMessage}
          onStatusChange={onStatusChange}
          onNoteSave={onNoteSave}
        />
        <JobLinkList links={links} />
      </div>
    </article>
  );
};
