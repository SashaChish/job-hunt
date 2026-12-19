import type { TrackedRole } from '@/core/domain/roles';
import {
  formatCvMatch,
  formatSalary,
  formatWorkMode,
  matchRatio,
  workModeKind,
} from '@/core/utils/formatRole';
import type { ListedRoleRow } from '@/features/search/types';

export const toListedRoleRows = (roles: readonly TrackedRole[]): ListedRoleRow[] =>
  roles.map(({ key, match, foundOn }) => ({
    key,
    title: match.title,
    company: match.company,
    salary: formatSalary(match.contracts),
    salaryFrom: match.salary_from,
    mode: workModeKind(match.work_mode),
    modeText: formatWorkMode(match.work_mode, match.cities),
    match: formatCvMatch(match),
    matchRatio: matchRatio(match),
    foundOn,
    links: match.links,
  }));
