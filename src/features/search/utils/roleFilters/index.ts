import { isStatus, type Status } from '@/core/constants/statuses';
import type { SortDirection } from '@/core/constants/sort';
import { hasStatus, statusSince } from '@/core/domain/followUp';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { isWorkModeKind, type WorkModeKind } from '@/core/utils/formatRole';
import { matchesQuery } from '@/core/utils/search';
import { uniqueSorted } from '@/core/utils/uniqueSorted';
import { ALL, NO_STATUS } from '@/features/search/constants';
import type {
  ListedRoleRow,
  RowFilters,
  Sort,
  SortColumn,
  StatusFilter,
} from '@/features/search/types';

const compareText = (first: string, second: string, direction: SortDirection): number =>
  (direction === 'ascending' ? 1 : -1) * first.localeCompare(second);

const missingLast = <T>(
  first: T | null,
  second: T | null,
  comparePresent: (first: T, second: T) => number,
): number => {
  if (first === null) return second === null ? 0 : 1;
  if (second === null) return -1;
  return comparePresent(first, second);
};

const compareNumbers = (
  first: number | null,
  second: number | null,
  direction: SortDirection,
): number =>
  missingLast(first, second, (present, other) =>
    direction === 'ascending' ? present - other : other - present,
  );

const compareStatusDates = (
  first: string | null,
  second: string | null,
  direction: SortDirection,
): number => missingLast(first, second, (present, other) => compareText(present, other, direction));

const statusDateOf = ({ key }: ListedRoleRow, roleStatuses: RoleStatuses): string | null => {
  const roleStatus = roleStatuses[key];
  return hasStatus(roleStatus) ? statusSince(roleStatus) : null;
};

const SORTERS: Record<
  SortColumn,
  (
    first: ListedRoleRow,
    second: ListedRoleRow,
    direction: SortDirection,
    roleStatuses: RoleStatuses,
  ) => number
> = {
  title: (first, second, direction) => compareText(first.title, second.title, direction),
  salary: (first, second, direction) =>
    compareNumbers(first.salaryFrom, second.salaryFrom, direction),
  mode: (first, second, direction) => compareText(first.modeText, second.modeText, direction),
  match: (first, second, direction) =>
    compareNumbers(first.matchRatio, second.matchRatio, direction),
  foundOn: (first, second, direction) => compareText(first.foundOn, second.foundOn, direction),
  statusSince: (first, second, direction, roleStatuses) =>
    compareStatusDates(
      statusDateOf(first, roleStatuses),
      statusDateOf(second, roleStatuses),
      direction,
    ),
};

export const nextSort = (current: Sort, column: SortColumn): Sort => ({
  column,
  direction:
    current.column === column && current.direction === 'ascending' ? 'descending' : 'ascending',
});

export const matchesStatusFilter = (status: Status | null, filter: StatusFilter): boolean => {
  if (filter === ALL) return true;
  if (filter === NO_STATUS) return status === null;
  return status === filter;
};

export const filterRoles = (
  rows: readonly ListedRoleRow[],
  { query, board, mode, status }: RowFilters,
  roleStatuses: RoleStatuses,
): ListedRoleRow[] =>
  rows.filter(
    (row) =>
      matchesQuery(query, row.title, row.company) &&
      (board === ALL || row.links.some(([name]) => name === board)) &&
      (mode === ALL || row.mode === mode) &&
      matchesStatusFilter(roleStatuses[row.key]?.status ?? null, status),
  );

export const sortRoles = (
  rows: readonly ListedRoleRow[],
  { column, direction }: Sort,
  roleStatuses: RoleStatuses,
): ListedRoleRow[] =>
  rows.toSorted((first, second) => SORTERS[column](first, second, direction, roleStatuses));

export const toStatusFilter = (value: string): StatusFilter =>
  isStatus(value) ? value : value === NO_STATUS ? NO_STATUS : ALL;

export const toModeFilter = (value: string): WorkModeKind | typeof ALL =>
  isWorkModeKind(value) ? value : ALL;

export const boardNamesOf = (rows: readonly ListedRoleRow[]): string[] =>
  uniqueSorted(rows.flatMap(({ links }) => links.map(([name]) => name)));
