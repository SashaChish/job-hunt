import type { RowFilters, Sort, SortColumn } from '@/features/search/types';

export const ALL = 'all';
export const NO_STATUS = 'none';
export const SORT_COLUMNS = ['title', 'salary', 'mode', 'match', 'foundOn', 'statusSince'] as const;

const COLUMN_LABELS: Record<SortColumn, string> = {
  title: 'Role',
  salary: 'Salary',
  mode: 'Mode',
  match: 'CV match',
  foundOn: 'Found',
  statusSince: 'Status since',
};

export const SORTABLE_COLUMNS = SORT_COLUMNS.map((column) => ({
  column,
  label: COLUMN_LABELS[column],
}));
export const INITIAL_FILTERS: RowFilters = { query: '', board: ALL, mode: ALL, status: ALL };
export const INITIAL_SORT: Sort = { column: 'foundOn', direction: 'descending' };
export const ROWS_PER_PAGE = 10;
export const INITIAL_PAGE = 1;
export const DROPPED_SECTION_ID = 'filtered-out';
