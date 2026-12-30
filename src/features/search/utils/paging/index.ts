import { INITIAL_PAGE, ROWS_PER_PAGE } from '@/features/search/constants';

export const pageCountOf = (rowCount: number): number => Math.ceil(rowCount / ROWS_PER_PAGE);

export const clampPage = (page: number, rowCount: number): number =>
  Math.min(Math.max(INITIAL_PAGE, Math.trunc(page)), Math.max(INITIAL_PAGE, pageCountOf(rowCount)));

export const pageRows = <Row>(rows: readonly Row[], page: number): Row[] =>
  rows.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

export const listedRolesNote = (rowCount: number, page: number, totalCount: number): string => {
  if (pageCountOf(rowCount) <= 1) return `${rowCount} of ${totalCount} listed roles`;
  const first = (page - 1) * ROWS_PER_PAGE + 1;
  const last = Math.min(page * ROWS_PER_PAGE, rowCount);
  return `${first}–${last} of ${rowCount} listed roles`;
};
