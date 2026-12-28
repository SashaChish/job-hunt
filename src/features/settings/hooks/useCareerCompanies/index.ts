import { useState } from 'react';
import { addCareerCompany } from '@/core/requests/addCareerCompany';
import { setCareerCompanyState } from '@/core/requests/setCareerCompanyState';
import type {
  CareerCompany,
  CareerCompanyAddition,
  CareerCompanyState,
} from '@/core/schemas/careerCompanies';
import { useAppStore } from '@/core/state';
import { describeError } from '@/core/utils/errors';

export interface CareerCompanies {
  companies: readonly CareerCompany[];
  isSaving: boolean;
  errorMessage: string;
  changeState: (company: CareerCompany, state: CareerCompanyState) => Promise<void>;
  add: (addition: CareerCompanyAddition) => Promise<boolean>;
}

const isSameCompany = (first: CareerCompany, second: CareerCompany): boolean =>
  first.board === second.board && first.token === second.token;

const withCompany = (
  companies: readonly CareerCompany[],
  stored: CareerCompany,
): CareerCompany[] =>
  companies.some((company) => isSameCompany(company, stored))
    ? companies.map((company) => (isSameCompany(company, stored) ? stored : company))
    : [...companies, stored];

export const useCareerCompanies = (initialCompanies: readonly CareerCompany[]): CareerCompanies => {
  const [companies, setCompanies] = useState<readonly CareerCompany[]>(initialCompanies);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const dismissNotice = useAppStore((state) => state.dismissNotice);

  const startSaving = (): void => {
    setIsSaving(true);
    setErrorMessage('');
    dismissNotice();
  };

  const changeState = async (company: CareerCompany, state: CareerCompanyState): Promise<void> => {
    setCompanies((current) => withCompany(current, { ...company, state }));
    startSaving();
    try {
      const stored = await setCareerCompanyState({
        board: company.board,
        token: company.token,
        state,
      });
      setCompanies((current) => withCompany(current, stored));
    } catch (error) {
      setCompanies((current) => withCompany(current, company));
      setErrorMessage(describeError(error));
    } finally {
      setIsSaving(false);
    }
  };

  const add = async (addition: CareerCompanyAddition): Promise<boolean> => {
    startSaving();
    try {
      const stored = await addCareerCompany(addition);
      setCompanies((current) => withCompany(current, stored));
      return true;
    } catch (error) {
      setErrorMessage(describeError(error));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  return { companies, isSaving, errorMessage, changeState, add };
};
