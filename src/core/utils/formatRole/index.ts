import type { Match } from '@/core/schemas/daySchema';
import { formatLongDate } from '@/core/utils/formatDate';

const NO_SALARY_TEXT = 'salary not disclosed';

export const WORK_MODE_KINDS = ['remote', 'hybrid', 'on-site'] as const;
export type WorkModeKind = (typeof WORK_MODE_KINDS)[number];

export const isWorkModeKind = (value: unknown): value is WorkModeKind =>
  WORK_MODE_KINDS.some((kind) => kind === value);

export const workModeKind = (workMode: string | null): WorkModeKind => {
  if (isWorkModeKind(workMode)) return workMode;
  return 'on-site';
};

export const formatSalary = (contracts: readonly string[]): string =>
  contracts.join('; ') || NO_SALARY_TEXT;

export const formatWorkMode = (workMode: string | null, cities: readonly string[]): string => {
  if (workMode === 'remote') return 'remote';
  const mode = workMode || 'on-site';
  return cities.length > 0 ? `${mode}: ${cities.join(', ')}` : mode;
};

export const matchRatio = ({ matched, missing }: Match): number | null => {
  const counted = matched.length + missing.length;
  return counted === 0 ? null : matched.length / counted;
};

export const formatCvMatch = (match: Match): string => {
  const counted = match.matched.length + match.missing.length;
  if (counted === 0) return 'unknown';
  const ratio = `${match.matched.length}/${counted}`;
  return match.missing.length > 0 ? `${ratio}; missing: ${match.missing.join(', ')}` : ratio;
};

export const matchFacts = (match: Match): readonly string[] => {
  const posted = match.posted_on === null ? null : `posted ${formatLongDate(match.posted_on)}`;
  return [
    match.links.map(([board]) => board).join(', '),
    formatWorkMode(match.work_mode, match.cities),
    formatSalary(match.contracts),
    ...(posted === null ? [] : [posted]),
    `CV match ${formatCvMatch(match)}`,
    ...match.notes.filter((note) => note !== posted),
  ];
};
