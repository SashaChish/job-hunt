import { useState } from 'react';
import type { Status } from '@/core/constants/applicationStatuses';
import { useApplications } from '@/core/hooks/useApplications';
import type { Applications } from '@/core/schemas/applicationSchema';
import { DroppedRolesTable } from './DroppedRolesTable';
import { ListedRolesTable } from './ListedRolesTable';
import { INITIAL_FILTERS, INITIAL_SORT, filterRoles, sortRoles, type RowFilters, type Sort } from './roleFilters';
import { SearchFilters } from './SearchFilters';
import { findDroppedRoles, type DroppedRoleRow, type ListedRoleRow } from './searchRows';
import './search-board.css';

interface SearchBoardProps {
  roles: readonly ListedRoleRow[];
  droppedRoles: readonly DroppedRoleRow[];
  initialApplications: Applications;
}

export const SearchBoard = ({ roles, droppedRoles, initialApplications }: SearchBoardProps) => {
  const [filters, setFilters] = useState<RowFilters>(INITIAL_FILTERS);
  const [sort, setSort] = useState<Sort>(INITIAL_SORT);
  const { applications, savingKey, errorMessage, changeStatus } = useApplications(initialApplications);
  const visibleRoles = sortRoles(filterRoles(roles, filters, applications), sort);
  const dropped = findDroppedRoles(droppedRoles, filters.query);

  const handleFilterChange = (change: Partial<RowFilters>): void => setFilters((current) => ({ ...current, ...change }));
  const handleStatusChange = (key: string, status: Status | null): void => void changeStatus(key, status);

  return (
    <>
      <section className="card">
        <SearchFilters filters={filters} rows={roles} onChange={handleFilterChange} />
        {errorMessage !== '' && (
          <p className="notice" role="alert">
            {errorMessage}
          </p>
        )}
        <p className="section-note">
          {visibleRoles.length} of {roles.length} listed roles. Typing two or more letters also searches the filtered-out roles.
        </p>
        <ListedRolesTable
          rows={visibleRoles}
          sort={sort}
          applications={applications}
          savingKey={savingKey}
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
