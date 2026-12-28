import { Button } from '@/components/Button/Button';
import { WarningIcon } from '@/components/WarningIcon/WarningIcon';
import { careerPageUrl, type CareerBoard } from '@/core/schemas/boards';
import type { CareerCompany, CareerCompanyState } from '@/core/schemas/careerCompanies';
import { checkedWhen, foundWhere, roleCounts } from '@/features/settings/utils/careerCompanyFacts';
import '@/features/settings/styles/settings-companies.css';

export interface CompanyAction {
  readonly label: string;
  readonly state: CareerCompanyState;
}

interface CareerCompanyRowProps {
  board: CareerBoard;
  company: CareerCompany;
  actions: readonly CompanyAction[];
  isDisabled: boolean;
  onStateChange: (company: CareerCompany, state: CareerCompanyState) => void;
}

export const CareerCompanyRow = ({
  board,
  company,
  actions,
  isDisabled,
  onStateChange,
}: CareerCompanyRowProps) => {
  const facts = [roleCounts(company), foundWhere(company), checkedWhen(company)].filter(
    (fact) => fact !== null,
  );
  return (
    <li className="settings-companies-row">
      <div className="settings-companies-company">
        <span className="settings-companies-name">{company.name}</span>
        <a
          className="settings-companies-link"
          href={careerPageUrl(board, company.token)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {company.token}
        </a>
        <span className="settings-companies-facts">{facts.join(' · ')}</span>
        {company.goneAt !== null && (
          <span className="settings-companies-gone">
            <WarningIcon />
            Page gone: the last check found no page under this token.
          </span>
        )}
      </div>
      <span className="settings-companies-actions">
        {actions.map(({ label, state }) => (
          <Button
            key={state}
            type="button"
            variant="quiet"
            isDisabled={isDisabled}
            ariaLabel={`${label}: ${company.name}`}
            onClick={() => onStateChange(company, state)}
          >
            {label}
          </Button>
        ))}
      </span>
    </li>
  );
};
