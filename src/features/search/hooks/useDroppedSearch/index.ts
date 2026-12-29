import { useEffect, useState } from 'react';
import { MIN_REJECTED_SEARCH_LENGTH } from '@/core/constants/limits';
import { searchDropped } from '@/core/requests/searchDropped';
import {
  answerFor,
  NOTHING_FOUND,
  type DroppedAnswer,
  type DroppedView,
} from '@/features/search/utils/droppedAnswer';

const SEARCH_DELAY_MS = 250;
const SEARCH_ERROR_MESSAGE = 'The filtered-out roles could not be searched.';

export const useDroppedSearch = (query: string): DroppedView => {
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

  return answerFor(answer, isSearchable ? words : '', isSearchable);
};
