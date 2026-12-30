import type { CareerCompany } from '@/core/schemas/careerCompanies';

const isSameCompany = (first: CareerCompany, second: CareerCompany): boolean =>
  first.board === second.board && first.token === second.token;

export const withCompany = (
  companies: readonly CareerCompany[],
  stored: CareerCompany,
): CareerCompany[] =>
  companies.some((company) => isSameCompany(company, stored))
    ? companies.map((company) => (isSameCompany(company, stored) ? stored : company))
    : [...companies, stored];
