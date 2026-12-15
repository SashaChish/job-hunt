import type { SortDirection } from '@/core/constants/sort';

interface SortHeaderProps {
  label: string;
  sortDirection: SortDirection | null;
  isNumeric: boolean;
  onSort: () => void;
}

const ARROWS: Record<SortDirection, string> = { ascending: '▲', descending: '▼' };

export const SortHeader = ({ label, sortDirection, isNumeric, onSort }: SortHeaderProps) => (
  <th scope="col" className={isNumeric ? 'num' : ''} aria-sort={sortDirection ?? 'none'}>
    <button type="button" className="sort-button" onClick={onSort}>
      {label}
      {sortDirection !== null && (
        <span aria-hidden="true">
          {' '}
          {ARROWS[sortDirection]}
        </span>
      )}
    </button>
  </th>
);
