import { Card } from '@/components/Card/Card';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import type { CareerBoard } from '@/core/schemas/boards';
import type {
  CareerCompany,
  CareerCompanyAddition,
  CareerCompanyState,
} from '@/core/schemas/careerCompanies';
import { careerCompanyGroups } from '@/features/settings/utils/careerCompanyGroups';
import { CareerCompanyAdd } from './CareerCompanyAdd';
import { CareerCompanyRow, type CompanyAction } from './CareerCompanyRow';
import '@/features/settings/styles/settings-board.css';
import '@/features/settings/styles/settings-companies.css';

const CAREER_PAGE_NOTE =
  'A run reads every role on the page of each company followed: the Role words do not narrow what it reads, and the rules judge each role as they judge the roles of the other boards.';

const FOLLOWED_ACTIONS: readonly CompanyAction[] = [{ label: 'Unfollow', state: 'proposed' }];
const PROPOSED_ACTIONS: readonly CompanyAction[] = [
  { label: 'Follow', state: 'followed' },
  { label: 'Hide', state: 'hidden' },
];
const HIDDEN_ACTIONS: readonly CompanyAction[] = [{ label: 'Propose again', state: 'proposed' }];

interface CareerCompaniesCardProps {
  board: CareerBoard;
  isOn: boolean;
  companies: readonly CareerCompany[];
  isSaving: boolean;
  errorMessage: string;
  onStateChange: (company: CareerCompany, state: CareerCompanyState) => void;
  onAdd: (addition: CareerCompanyAddition) => Promise<boolean>;
}

export const CareerCompaniesCard = ({
  board,
  isOn,
  companies,
  isSaving,
  errorMessage,
  onStateChange,
  onAdd,
}: CareerCompaniesCardProps) => {
  const { followed, proposed, hidden } = careerCompanyGroups(companies, board.key);
  return (
    <Card title={board.name} note={`${board.note} ${CAREER_PAGE_NOTE}`} className="settings-board">
      {!isOn && (
        <p className="section-note settings-hint">
          Switched off: a run reads none of these pages. Switch it on in the list to read the
          companies followed.
        </p>
      )}
      {errorMessage !== '' && <ErrorNotice text={errorMessage} />}

      <h3 className="settings-subheading">Following ({followed.length})</h3>
      {followed.length === 0 ? (
        <p className="section-note">
          No company yet. Follow one of those proposed below, or add one by its token.
        </p>
      ) : (
        <ul className="settings-companies">
          {followed.map((company) => (
            <CareerCompanyRow
              key={company.token}
              board={board}
              company={company}
              actions={FOLLOWED_ACTIONS}
              isDisabled={isSaving}
              onStateChange={onStateChange}
            />
          ))}
        </ul>
      )}
      <CareerCompanyAdd board={board} isDisabled={isSaving} onAdd={onAdd} />

      <h3 className="settings-subheading">Proposed ({proposed.length})</h3>
      <p className="section-note">
        Each run tries on Greenhouse, Lever and Ashby a few companies that the other boards listed
        for the role, and checks the pages it knows once a week. A name can belong to another
        company: open the page before following it.
      </p>
      {proposed.length > 0 && (
        <ul className="settings-companies">
          {proposed.map((company) => (
            <CareerCompanyRow
              key={company.token}
              board={board}
              company={company}
              actions={PROPOSED_ACTIONS}
              isDisabled={isSaving}
              onStateChange={onStateChange}
            />
          ))}
        </ul>
      )}

      {hidden.length > 0 && (
        <details className="settings-companies-hidden">
          <summary>Hidden ({hidden.length})</summary>
          <ul className="settings-companies">
            {hidden.map((company) => (
              <CareerCompanyRow
                key={company.token}
                board={board}
                company={company}
                actions={HIDDEN_ACTIONS}
                isDisabled={isSaving}
                onStateChange={onStateChange}
              />
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
};
