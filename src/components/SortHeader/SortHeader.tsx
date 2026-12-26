import type { SortDirection } from '@/core/constants/sort';
import './sort-header.css';

interface SortHeaderProps {
  label: string;
  sortDirection: SortDirection | null;
  onSort: () => void;
}

const ARROWS: Record<SortDirection, string> = { ascending: '▲', descending: '▼' };

export const SortHeader = ({ label, sortDirection, onSort }: SortHeaderProps) => (
  <th scope="col" aria-sort={sortDirection ?? 'none'}>
    <button type="button" className="sort-header-button" onClick={onSort}>
      {label}
      {sortDirection !== null && <span aria-hidden="true"> {ARROWS[sortDirection]}</span>}
    </button>
  </th>
);
