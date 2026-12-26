import { useEffect, useState } from 'react';
import { MIN_REJECTED_SEARCH_LENGTH } from '@/core/constants/limits';
import { searchDropped } from '@/core/requests/searchDropped';
import {
  answerFor,
  NOTHING_FOUND,
  type DroppedAnswer,
} from '@/features/search/utils/droppedAnswer';

/** How long the query must stay the same before the server is asked. */
const SEARCH_DELAY_MS = 250;
const SEARCH_ERROR_MESSAGE = 'The filtered-out roles could not be searched.';

/**
 * Searches the filtered-out roles on the server once the query has not changed for SEARCH_DELAY_MS. An answer shows
 * only for the query it was asked for, and one that arrives after the query changed is dropped. A query shorter than
 * the minimum finds nothing and asks nothing.
 */
export const useDroppedSearch = (query: string): Omit<DroppedAnswer, 'query'> => {
  const [answer, setAnswer] = useState<DroppedAnswer | null>(null);
  const words = query.trim();
  const isSearchable = words.length >= MIN_REJECTED_SEARCH_LENGTH;

  useEffect(() => {
    if (!isSearchable) return undefined;
    let isCurrent = true;
    const timer = setTimeout(() => {
      searchDropped(words).then(
        (found) => {
          if (isCurrent) setAnswer({ query: words, found, errorMessage: '' });
        },
        () => {
          if (isCurrent) {
            setAnswer({ query: words, found: NOTHING_FOUND, errorMessage: SEARCH_ERROR_MESSAGE });
          }
        },
      );
    }, SEARCH_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [words, isSearchable]);

  return answerFor(answer, isSearchable ? words : '');
};
