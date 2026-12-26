import { ALL, INITIAL_FILTERS } from '@/features/search/constants';
import type { RowFilters } from '@/features/search/types';
import { toModeFilter, toStatusFilter } from '@/features/search/utils/roleFilters';

const QUERY_PARAM = 'q';
const BOARD_PARAM = 'board';
const MODE_PARAM = 'mode';
const STATUS_PARAM = 'status';

/** The filters a link or a reload carries. A value the page does not know falls back to its default, so an old link still opens. */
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

/** Only what differs from the defaults, so the address of an untouched page stays clean. */
export const filtersToParams = ({ query, board, mode, status }: RowFilters): URLSearchParams => {
  const params = new URLSearchParams();
  if (query !== INITIAL_FILTERS.query) params.set(QUERY_PARAM, query);
  if (board !== ALL) params.set(BOARD_PARAM, board);
  if (mode !== ALL) params.set(MODE_PARAM, mode);
  if (status !== ALL) params.set(STATUS_PARAM, status);
  return params;
};
