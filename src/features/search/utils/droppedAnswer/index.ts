import type { DroppedSearch } from '@/core/schemas/droppedSearchSchema';

export type DroppedSearchState = 'idle' | 'searching' | 'none' | 'found' | 'failed';

export interface DroppedAnswer {
  query: string;
  found: DroppedSearch;
  errorMessage: string;
}

export interface DroppedView {
  state: DroppedSearchState;
  found: DroppedSearch;
  errorMessage: string;
}

export const NOTHING_FOUND: DroppedSearch = { rows: [], totalCount: 0 };

/** An answer is shown only for the query it was asked for, so the results of an earlier query never stay beside a later one. */
export const answerFor = (
  answer: DroppedAnswer | null,
  query: string,
  isSearchable: boolean,
): DroppedView => {
  if (!isSearchable) return { state: 'idle', found: NOTHING_FOUND, errorMessage: '' };
  if (answer === null || answer.query !== query) {
    return { state: 'searching', found: NOTHING_FOUND, errorMessage: '' };
  }
  if (answer.errorMessage !== '') {
    return { state: 'failed', found: NOTHING_FOUND, errorMessage: answer.errorMessage };
  }
  return {
    state: answer.found.totalCount > 0 ? 'found' : 'none',
    found: answer.found,
    errorMessage: '',
  };
};
