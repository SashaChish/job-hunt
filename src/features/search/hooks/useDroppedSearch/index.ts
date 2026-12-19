import { useEffect, useRef, useState } from 'react';
import { MIN_REJECTED_SEARCH_LENGTH } from '@/core/constants/limits';
import { searchDropped } from '@/core/requests/searchDropped';
import type { DroppedSearch } from '@/core/schemas/droppedSearchSchema';

/** How long the query must stay the same before the server is asked. */
const SEARCH_DELAY_MS = 250;
const SEARCH_ERROR_MESSAGE = 'The filtered-out roles could not be searched.';

export interface DroppedSearchResult {
  found: DroppedSearch;
  /** Empty unless the latest search failed. */
  errorMessage: string;
}

const NOTHING_FOUND: DroppedSearchResult = { found: { rows: [], totalCount: 0 }, errorMessage: '' };

/**
 * Searches the filtered-out roles on the server once the query has not changed for SEARCH_DELAY_MS. The answer to the
 * latest search wins over one that arrives late. A query shorter than the minimum finds nothing and asks nothing.
 */
export const useDroppedSearch = (query: string): DroppedSearchResult => {
  const [result, setResult] = useState(NOTHING_FOUND);
  const requestCounter = useRef(0);
  const words = query.trim();
  const isSearchable = words.length >= MIN_REJECTED_SEARCH_LENGTH;

  useEffect(() => {
    if (!isSearchable) return undefined;
    const timer = setTimeout(() => {
      requestCounter.current += 1;
      const requestId = requestCounter.current;
      const isLatest = (): boolean => requestCounter.current === requestId;
      searchDropped(words).then(
        (found) => {
          if (isLatest()) setResult({ found, errorMessage: '' });
        },
        () => {
          if (isLatest()) setResult({ ...NOTHING_FOUND, errorMessage: SEARCH_ERROR_MESSAGE });
        },
      );
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [words, isSearchable]);

  return isSearchable ? result : NOTHING_FOUND;
};
