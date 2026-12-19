import { getStatusLabel, STATUSES } from '@/core/constants/applicationStatuses';
import { WORK_MODE_KINDS, type WorkModeKind } from '@/core/utils/formatRole';
import { uniqueSorted } from '@/core/utils/formatDate';
import { ALL, NO_STATUS } from '@/features/search/constants';
import type { ListedRoleRow, RowFilters } from '@/features/search/types';
import { toModeFilter, toStatusFilter } from '@/features/search/utils/roleFilters';

const MODE_LABELS: Record<WorkModeKind, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  'on-site': 'On-site',
};

interface SearchFiltersProps {
  filters: RowFilters;
  rows: readonly ListedRoleRow[];
  onChange: (change: Partial<RowFilters>) => void;
}

export const SearchFilters = ({ filters, rows, onChange }: SearchFiltersProps) => {
  const boards = uniqueSorted(rows.flatMap(({ links }) => links.map(([name]) => name)));

  return (
    <div className="search-filters">
      <label>
        Search
        <input
          className="text-input"
          type="search"
          placeholder="Title or company"
          value={filters.query}
          onChange={(event) => onChange({ query: event.target.value })}
        />
      </label>
      <label>
        Board
        <select
          className="select"
          value={filters.board}
          onChange={(event) => onChange({ board: event.target.value })}
        >
          <option value={ALL}>All boards</option>
          {boards.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Mode
        <select
          className="select"
          value={filters.mode}
          onChange={(event) => onChange({ mode: toModeFilter(event.target.value) })}
        >
          <option value={ALL}>Any</option>
          {WORK_MODE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {MODE_LABELS[kind]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Status
        <select
          className="select"
          value={filters.status}
          onChange={(event) => onChange({ status: toStatusFilter(event.target.value) })}
        >
          <option value={ALL}>Any</option>
          <option value={NO_STATUS}>Not set</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {getStatusLabel(status)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
};
