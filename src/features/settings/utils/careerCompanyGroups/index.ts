import type { CareerBoardKey } from '@/core/constants/boards';
import type { CareerCompany } from '@/core/schemas/careerCompanies';

export interface CareerCompanyGroups {
  readonly followed: readonly CareerCompany[];
  readonly proposed: readonly CareerCompany[];
  readonly hidden: readonly CareerCompany[];
}

const byName = (first: CareerCompany, second: CareerCompany): number =>
  first.name.localeCompare(second.name, 'en', { sensitivity: 'base' }) ||
  first.token.localeCompare(second.token);

const countOrLowest = (count: number | null): number => count ?? -1;

const byPromise = (first: CareerCompany, second: CareerCompany): number =>
  countOrLowest(second.fittingRoles) - countOrLowest(first.fittingRoles) ||
  countOrLowest(second.openRoles) - countOrLowest(first.openRoles) ||
  second.foundAt.localeCompare(first.foundAt) ||
  byName(first, second);

export const careerCompanyGroups = (
  companies: readonly CareerCompany[],
  board: CareerBoardKey,
): CareerCompanyGroups => {
  const ofBoard = companies.filter((company) => company.board === board);
  return {
    followed: ofBoard.filter(({ state }) => state === 'followed').toSorted(byName),
    proposed: ofBoard.filter(({ state }) => state === 'proposed').toSorted(byPromise),
    hidden: ofBoard.filter(({ state }) => state === 'hidden').toSorted(byName),
  };
};
