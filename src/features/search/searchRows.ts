import type { DroppedRole, TrackedRole } from '@/core/domain/roles';
import { MIN_REJECTED_SEARCH_LENGTH, REJECTED_SEARCH_LIMIT } from '@/core/constants/limits';
import { formatCvMatch, formatSalary, formatWorkMode, matchRatio, workModeKind, type WorkModeKind } from '@/core/utils/formatRole';
import { matchesQuery } from '@/core/utils/search';

/** One listed role as the search table shows it. */
export interface ListedRoleRow {
  key: string;
  title: string;
  company: string;
  salary: string;
  salaryFrom: number | null;
  mode: WorkModeKind;
  modeText: string;
  match: string;
  matchRatio: number | null;
  foundOn: string;
  links: readonly (readonly [string, string])[];
}

/** One filtered-out role as the search results show it. */
export interface DroppedRoleRow {
  id: string;
  title: string;
  company: string;
  reason: string;
  url: string | null;
  date: string;
}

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

export const toDroppedRoleRows = (dropped: readonly DroppedRole[]): DroppedRoleRow[] =>
  dropped.map(({ id, date, role }) => ({
    id,
    title: role.title,
    company: role.company,
    reason: role.reason,
    url: role.url ?? null,
    date,
  }));

export interface DroppedSearch {
  /** The matches that are shown, newest first. */
  rows: DroppedRoleRow[];
  /** Every match, also those beyond the limit. */
  totalCount: number;
}

/** Filtered-out roles that match the query. A query of one letter or less matches nothing. */
export const findDroppedRoles = (rows: readonly DroppedRoleRow[], query: string): DroppedSearch => {
  const trimmed = query.trim();
  if (trimmed.length < MIN_REJECTED_SEARCH_LENGTH) return { rows: [], totalCount: 0 };
  const matches = rows.filter((row) => matchesQuery(trimmed, row.title, row.company));
  return { rows: matches.slice(0, REJECTED_SEARCH_LIMIT), totalCount: matches.length };
};
