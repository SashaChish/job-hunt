import { SelectField } from '@/components/SelectField/SelectField';
import { TextField } from '@/components/TextField/TextField';
import { getStatusLabel, NO_STATUS_LABEL, STATUSES } from '@/core/constants/statuses';
import { WORK_MODE_KINDS, type WorkModeKind } from '@/core/utils/formatRole';
import { ALL, NO_STATUS } from '@/features/search/constants';
import type { ListedRoleRow, RowFilters } from '@/features/search/types';
import { boardNamesOf, toModeFilter, toStatusFilter } from '@/features/search/utils/roleFilters';

const MODE_LABELS: Record<WorkModeKind, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  'on-site': 'On-site',
};

const MODE_OPTIONS = [
  { value: ALL, label: 'Any' },
  ...WORK_MODE_KINDS.map((kind) => ({ value: kind, label: MODE_LABELS[kind] })),
];

const STATUS_OPTIONS = [
  { value: ALL, label: 'Any' },
  { value: NO_STATUS, label: NO_STATUS_LABEL },
  ...STATUSES.map((status) => ({ value: status, label: getStatusLabel(status) })),
];

interface SearchFiltersProps {
  filters: RowFilters;
  rows: readonly ListedRoleRow[];
  onChange: (change: Partial<RowFilters>) => void;
}

export const SearchFilters = ({ filters, rows, onChange }: SearchFiltersProps) => {
  const boardOptions = [
    { value: ALL, label: 'All boards' },
    ...boardNamesOf(rows).map((name) => ({ value: name, label: name })),
  ];

  return (
    <div className="search-filters">
      <TextField
        label="Search"
        type="search"
        placeholder="Title or company"
        value={filters.query}
        isDisabled={false}
        onChange={(query) => onChange({ query })}
      />
      <SelectField
        label="Board"
        options={boardOptions}
        value={filters.board}
        isDisabled={false}
        onChange={(board) => onChange({ board })}
      />
      <SelectField
        label="Mode"
        options={MODE_OPTIONS}
        value={filters.mode}
        isDisabled={false}
        onChange={(mode) => onChange({ mode: toModeFilter(mode) })}
      />
      <SelectField
        label="Status"
        options={STATUS_OPTIONS}
        value={filters.status}
        isDisabled={false}
        onChange={(status) => onChange({ status: toStatusFilter(status) })}
      />
    </div>
  );
};
