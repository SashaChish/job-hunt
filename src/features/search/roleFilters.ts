import { isStatus, type Status } from '@/core/constants/applicationStatuses';
import type { SortDirection } from '@/core/constants/sort';
import type { Applications } from '@/core/schemas/applicationSchema';
import { isWorkModeKind, type WorkModeKind } from '@/core/utils/formatRole';
import { matchesQuery } from '@/core/utils/search';
import type { ListedRoleRow } from './searchRows';

export const ALL = 'all';
export const NO_STATUS = 'none';

const SORT_COLUMNS = ['title', 'salary', 'mode', 'match', 'foundOn'] as const;
type SortColumn = (typeof SORT_COLUMNS)[number];
type StatusFilter = 'all' | 'none' | Status;

export interface RowFilters {
  query: string;
  board: string;
  mode: WorkModeKind | typeof ALL;
  status: StatusFilter;
}

export interface Sort {
  column: SortColumn;
  direction: SortDirection;
}

const COLUMN_LABELS: Record<SortColumn, string> = { title: 'Role', salary: 'Salary', mode: 'Mode', match: 'CV match', foundOn: 'Found' };

export const SORTABLE_COLUMNS = SORT_COLUMNS.map((column) => ({ column, label: COLUMN_LABELS[column] }));

export const INITIAL_FILTERS: RowFilters = { query: '', board: ALL, mode: ALL, status: ALL };
export const INITIAL_SORT: Sort = { column: 'foundOn', direction: 'descending' };

const compareText = (first: string, second: string, direction: SortDirection): number =>
  (direction === 'ascending' ? 1 : -1) * first.localeCompare(second);

/** A missing value sorts after every present one, whichever way the column is sorted. */
const compareNumbers = (first: number | null, second: number | null, direction: SortDirection): number => {
  if (first === null) return second === null ? 0 : 1;
  if (second === null) return -1;
  return direction === 'ascending' ? first - second : second - first;
};

const SORTERS: Record<SortColumn, (first: ListedRoleRow, second: ListedRoleRow, direction: SortDirection) => number> = {
  title: (first, second, direction) => compareText(first.title, second.title, direction),
  salary: (first, second, direction) => compareNumbers(first.salaryFrom, second.salaryFrom, direction),
  mode: (first, second, direction) => compareText(first.modeText, second.modeText, direction),
  match: (first, second, direction) => compareNumbers(first.matchRatio, second.matchRatio, direction),
  foundOn: (first, second, direction) => compareText(first.foundOn, second.foundOn, direction),
};

export const nextSort = (current: Sort, column: SortColumn): Sort => ({
  column,
  direction: current.column === column && current.direction === 'ascending' ? 'descending' : 'ascending',
});

export const matchesStatusFilter = (status: Status | null, filter: StatusFilter): boolean => {
  if (filter === ALL) return true;
  if (filter === NO_STATUS) return status === null;
  return status === filter;
};

export const filterRoles = (rows: readonly ListedRoleRow[], { query, board, mode, status }: RowFilters, applications: Applications): ListedRoleRow[] =>
  rows.filter(
    (row) =>
      matchesQuery(query, row.title, row.company) &&
      (board === ALL || row.links.some(([name]) => name === board)) &&
      (mode === ALL || row.mode === mode) &&
      matchesStatusFilter(applications[row.key]?.status ?? null, status),
  );

export const sortRoles = (rows: readonly ListedRoleRow[], { column, direction }: Sort): ListedRoleRow[] =>
  rows.toSorted((first, second) => SORTERS[column](first, second, direction));

export const toStatusFilter = (value: string): StatusFilter => (isStatus(value) ? value : value === NO_STATUS ? NO_STATUS : ALL);

export const toModeFilter = (value: string): WorkModeKind | typeof ALL => (isWorkModeKind(value) ? value : ALL);
