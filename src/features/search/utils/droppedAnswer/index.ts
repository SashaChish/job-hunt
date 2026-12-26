import type { DroppedSearch } from '@/core/schemas/droppedSearchSchema';

export interface DroppedAnswer {
  /** The trimmed query the server answered. */
  query: string;
  found: DroppedSearch;
  /** Empty unless the search failed. */
  errorMessage: string;
}

export const NOTHING_FOUND: DroppedSearch = { rows: [], totalCount: 0 };

/** An answer is shown only for the query it was asked for, so the results of an earlier query never stay beside a later one. */
export const answerFor = (
  answer: DroppedAnswer | null,
  query: string,
): Pick<DroppedAnswer, 'found' | 'errorMessage'> =>
  answer !== null && answer.query === query
    ? { found: answer.found, errorMessage: answer.errorMessage }
    : { found: NOTHING_FOUND, errorMessage: '' };
