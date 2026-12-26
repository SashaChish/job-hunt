import { useEffect, useState } from 'react';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import type { Status } from '@/core/constants/applicationStatuses';
import { useApplications } from '@/core/hooks/useApplications';
import type { Applications } from '@/core/schemas/applicationSchema';
import { DroppedRolesTable } from './DroppedRolesTable';
import { ListedRolesTable } from './ListedRolesTable';
import { INITIAL_SORT } from '@/features/search/constants';
import { SearchFilters } from './SearchFilters';
import { useDroppedSearch } from '@/features/search/hooks/useDroppedSearch';
import type { ListedRoleRow, RowFilters, Sort } from '@/features/search/types';
import { filtersToParams } from '@/features/search/utils/filterParams';
import { filterRoles, sortRoles } from '@/features/search/utils/roleFilters';
import '@/features/search/styles/search-board.css';

interface SearchBoardProps {
  roles: readonly ListedRoleRow[];
  initialApplications: Applications;
  initialFilters: RowFilters;
}

export const SearchBoard = ({ roles, initialApplications, initialFilters }: SearchBoardProps) => {
  const [filters, setFilters] = useState<RowFilters>(initialFilters);
  const [sort, setSort] = useState<Sort>(INITIAL_SORT);
  const { applications, savingKeys, errors, changeStatus } = useApplications(initialApplications);
  const visibleRoles = sortRoles(filterRoles(roles, filters, applications), sort);
  const { found: dropped, errorMessage: searchErrorMessage } = useDroppedSearch(filters.query);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.search = filtersToParams(filters).toString();
    window.history.replaceState(window.history.state, '', url);
  }, [filters]);

  const handleFilterChange = (change: Partial<RowFilters>): void =>
    setFilters((current) => ({ ...current, ...change }));
  const handleStatusChange = (key: string, status: Status | null): void =>
    void changeStatus(key, status);

  return (
    <>
      <section className="card">
        <SearchFilters filters={filters} rows={roles} onChange={handleFilterChange} />
        <p className="section-note">
          {visibleRoles.length} of {roles.length} listed roles. Typing two or more letters also
          searches the filtered-out roles.
        </p>
        {searchErrorMessage !== '' && <ErrorNotice text={searchErrorMessage} />}
        <ListedRolesTable
          rows={visibleRoles}
          sort={sort}
          applications={applications}
          savingKeys={savingKeys}
          errors={errors}
          onSort={setSort}
          onStatusChange={handleStatusChange}
        />
      </section>
      {dropped.totalCount > 0 && (
        <section className="card">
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
