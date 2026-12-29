import { DROPPED_SECTION_ID } from '@/features/search/constants';
import type { DroppedSearchState } from '@/features/search/utils/droppedAnswer';
import { listedRolesNote } from '@/features/search/utils/paging';

interface SearchSummaryProps {
  rowCount: number;
  totalCount: number;
  page: number;
  droppedState: DroppedSearchState;
  droppedCount: number;
}

const DROPPED_NOTES: Partial<Record<DroppedSearchState, string>> = {
  searching: 'Searching the filtered-out roles…',
  none: 'No filtered-out role matches.',
};

export const SearchSummary = ({
  rowCount,
  totalCount,
  page,
  droppedState,
  droppedCount,
}: SearchSummaryProps) => {
  const isDroppedShown = droppedState !== 'idle' && droppedState !== 'failed';

  return (
    <p className="section-note">
      {listedRolesNote(rowCount, page, totalCount)}
      {isDroppedShown && <span aria-hidden="true"> · </span>}
      <span role="status">{DROPPED_NOTES[droppedState] ?? ''}</span>
      {droppedState === 'found' && (
        <a href={`#${DROPPED_SECTION_ID}`}>{droppedCount} filtered out</a>
      )}
    </p>
  );
};
