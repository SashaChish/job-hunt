import { useState } from 'react';
import { addCareerCompany } from '@/core/requests/addCareerCompany';
import { setCareerCompanyState } from '@/core/requests/setCareerCompanyState';
import type {
  CareerCompany,
  CareerCompanyAddition,
  CareerCompanyState,
} from '@/core/schemas/careerCompanies';
import { useSaveRequest } from '@/features/settings/hooks/useSaveRequest';
import { withCompany } from '@/features/settings/utils/careerCompanyList';

export interface CareerCompanies {
  companies: readonly CareerCompany[];
  isSaving: boolean;
  errorMessage: string;
  changeState: (company: CareerCompany, state: CareerCompanyState) => Promise<void>;
  add: (addition: CareerCompanyAddition) => Promise<boolean>;
}

export const useCareerCompanies = (initialCompanies: readonly CareerCompany[]): CareerCompanies => {
  const [companies, setCompanies] = useState<readonly CareerCompany[]>(initialCompanies);
  const { isSaving, errorMessage, save } = useSaveRequest();

  const changeState = async (company: CareerCompany, state: CareerCompanyState): Promise<void> => {
    setCompanies((current) => withCompany(current, { ...company, state }));
    const outcome = await save(() =>
      setCareerCompanyState({ board: company.board, token: company.token, state }),
    );
    setCompanies((current) => withCompany(current, outcome.isSaved ? outcome.value : company));
  };

  const add = async (addition: CareerCompanyAddition): Promise<boolean> => {
    const outcome = await save(() => addCareerCompany(addition));
    if (outcome.isSaved) setCompanies((current) => withCompany(current, outcome.value));
    return outcome.isSaved;
  };

  return { companies, isSaving, errorMessage, changeState, add };
};
