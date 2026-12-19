import type { Status } from '@/core/constants/applicationStatuses';
import type { SortDirection } from '@/core/constants/sort';
import type { WorkModeKind } from '@/core/utils/formatRole';
import type { ALL, SORT_COLUMNS } from '@/features/search/constants';

type StatusFilter = 'all' | 'none' | Status;

export type SortColumn = (typeof SORT_COLUMNS)[number];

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
