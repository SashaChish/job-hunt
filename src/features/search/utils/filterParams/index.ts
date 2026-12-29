import { ALL, INITIAL_FILTERS, INITIAL_PAGE } from '@/features/search/constants';
import type { RowFilters } from '@/features/search/types';
import { toModeFilter, toStatusFilter } from '@/features/search/utils/roleFilters';

const QUERY_PARAM = 'q';
const BOARD_PARAM = 'board';
const MODE_PARAM = 'mode';
const STATUS_PARAM = 'status';
const PAGE_PARAM = 'page';

/** A value the page does not know falls back to its default, so an old link still opens. */
export const filtersFromParams = (
  params: URLSearchParams,
  boardNames: readonly string[],
): RowFilters => {
  const board = params.get(BOARD_PARAM) ?? ALL;
  return {
    query: params.get(QUERY_PARAM) ?? INITIAL_FILTERS.query,
    board: boardNames.includes(board) ? board : ALL,
    mode: toModeFilter(params.get(MODE_PARAM) ?? ALL),
    status: toStatusFilter(params.get(STATUS_PARAM) ?? ALL),
  };
};

export const pageFromParams = (params: URLSearchParams): number => {
  const page = Number(params.get(PAGE_PARAM));
  return Number.isInteger(page) && page >= INITIAL_PAGE ? page : INITIAL_PAGE;
};

export const filtersToParams = (
  { query, board, mode, status }: RowFilters,
  page: number,
): URLSearchParams => {
  const params = new URLSearchParams();
  if (query !== INITIAL_FILTERS.query) params.set(QUERY_PARAM, query);
  if (board !== ALL) params.set(BOARD_PARAM, board);
  if (mode !== ALL) params.set(MODE_PARAM, mode);
  if (status !== ALL) params.set(STATUS_PARAM, status);
  if (page !== INITIAL_PAGE) params.set(PAGE_PARAM, String(page));
  return params;
};
