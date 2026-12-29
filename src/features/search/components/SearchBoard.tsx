import { useEffect, useRef, useState } from 'react';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import { Pagination } from '@/components/Pagination/Pagination';
import type { Status } from '@/core/constants/applicationStatuses';
import { useApplications } from '@/core/hooks/useApplications';
import type { Applications } from '@/core/schemas/applicationSchema';
import { DroppedRolesTable } from './DroppedRolesTable';
import { ListedRolesTable } from './ListedRolesTable';
import { SearchSummary } from './SearchSummary';
import {
  DROPPED_SECTION_ID,
  INITIAL_PAGE,
  INITIAL_SORT,
  ROWS_PER_PAGE,
} from '@/features/search/constants';
import { SearchFilters } from './SearchFilters';
import { useDroppedSearch } from '@/features/search/hooks/useDroppedSearch';
import type { ListedRoleRow, RowFilters, Sort } from '@/features/search/types';
import { filtersToParams } from '@/features/search/utils/filterParams';
import { clampPage, pageCountOf } from '@/features/search/utils/paging';
import { filterRoles, sortRoles } from '@/features/search/utils/roleFilters';
import '@/features/search/styles/search-board.css';

const PAGES_LABEL = 'Pages of listed roles';

interface SearchBoardProps {
  roles: readonly ListedRoleRow[];
  initialApplications: Applications;
  initialFilters: RowFilters;
  initialPage: number;
}

export const SearchBoard = ({
  roles,
  initialApplications,
  initialFilters,
  initialPage,
}: SearchBoardProps) => {
  const [filters, setFilters] = useState<RowFilters>(initialFilters);
  const [sort, setSort] = useState<Sort>(INITIAL_SORT);
  const [page, setPage] = useState(initialPage);
  const listRef = useRef<HTMLDivElement>(null);
  const { applications, savingKeys, errors, changeStatus } = useApplications(initialApplications);
  const visibleRoles = sortRoles(filterRoles(roles, filters, applications), sort);
  const pageCount = pageCountOf(visibleRoles.length);
  const currentPage = clampPage(page, visibleRoles.length);
  const pageRows = visibleRoles.slice(
    (currentPage - 1) * ROWS_PER_PAGE,
    currentPage * ROWS_PER_PAGE,
  );
  const {
    state: droppedState,
    found: dropped,
    errorMessage: searchErrorMessage,
  } = useDroppedSearch(filters.query);
  const hasSeveralPages = pageCount > 1;

  useEffect(() => {
    const url = new URL(window.location.href);
    url.search = filtersToParams(filters, currentPage).toString();
    window.history.replaceState(window.history.state, '', url);
  }, [filters, currentPage]);

  const rewindList = (): void => {
    if (listRef.current !== null) listRef.current.scrollTop = 0;
  };
  const handleFilterChange = (change: Partial<RowFilters>): void => {
    setFilters((current) => ({ ...current, ...change }));
    setPage(INITIAL_PAGE);
    rewindList();
  };
  const handleSort = (nextSort: Sort): void => {
    setSort(nextSort);
    setPage(INITIAL_PAGE);
    rewindList();
  };
  const handlePageChange = (nextPage: number): void => {
    setPage(nextPage);
    rewindList();
    listRef.current?.focus({ preventScroll: true });
  };
  const handleStatusChange = (key: string, status: Status | null): void =>
    void changeStatus(key, status);

  return (
    <>
      <section className="card search-board">
        <SearchFilters filters={filters} rows={roles} onChange={handleFilterChange} />
        {searchErrorMessage !== '' && <ErrorNotice text={searchErrorMessage} />}
        <div className="search-board-list" ref={listRef} tabIndex={-1}>
          <ListedRolesTable
            rows={pageRows}
            sort={sort}
            applications={applications}
            savingKeys={savingKeys}
            errors={errors}
            onSort={handleSort}
            onStatusChange={handleStatusChange}
          />
        </div>
        <div className="search-board-footer">
          <SearchSummary
            rowCount={visibleRoles.length}
            totalCount={roles.length}
            page={currentPage}
            droppedState={droppedState}
            droppedCount={dropped.totalCount}
          />
          {hasSeveralPages && (
            <Pagination
              label={PAGES_LABEL}
              value={currentPage}
              pageCount={pageCount}
              onChange={handlePageChange}
            />
          )}
        </div>
      </section>
      {droppedState === 'found' && (
        <section className="card" id={DROPPED_SECTION_ID}>
          <h2>
            Filtered out
            <span className="count">{dropped.totalCount}</span>
          </h2>
          <DroppedRolesTable rows={dropped.rows} totalCount={dropped.totalCount} />
        </section>
      )}
    </>
  );
};
