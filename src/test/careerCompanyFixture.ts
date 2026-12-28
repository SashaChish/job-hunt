import type { CareerCompany } from '@/core/schemas/careerCompanies';

export const makeCareerCompany = (overrides: Partial<CareerCompany> = {}): CareerCompany => ({
  board: 'greenhouse',
  token: 'gitlab',
  name: 'GitLab',
  state: 'followed',
  foundVia: null,
  foundAt: '2026-12-20T08:00:00.000Z',
  checkedAt: '2026-12-26T08:00:00.000Z',
  openRoles: 12,
  fittingRoles: 2,
  goneAt: null,
  ...overrides,
});
