import { describe, expect, it } from 'vitest';
import { answerFor, NOTHING_FOUND, type DroppedAnswer } from './index';

const QUERY = 'react';
const answer: DroppedAnswer = {
  query: QUERY,
  found: { rows: [], totalCount: 3 },
  errorMessage: '',
};

describe('answerFor', () => {
  it('is idle while the query is too short to search, whatever it holds', () => {
    expect(answerFor(answer, QUERY, false)).toEqual({
      state: 'idle',
      found: NOTHING_FOUND,
      errorMessage: '',
    });
    expect(answerFor(null, '', false).state).toBe('idle');
  });

  it('searches before an answer to the query, and for another query', () => {
    expect(answerFor(null, QUERY, true).state).toBe('searching');
    expect(answerFor(answer, 'reacts', true)).toEqual({
      state: 'searching',
      found: NOTHING_FOUND,
      errorMessage: '',
    });
  });

  it('shows the answer to the same query', () => {
    expect(answerFor(answer, QUERY, true)).toEqual({
      state: 'found',
      found: answer.found,
      errorMessage: '',
    });
  });

  it('tells a search that found nothing from one that failed', () => {
    expect(answerFor({ ...answer, found: NOTHING_FOUND }, QUERY, true).state).toBe('none');

    const failed: DroppedAnswer = { ...answer, found: NOTHING_FOUND, errorMessage: 'failed' };
    expect(answerFor(failed, QUERY, true)).toEqual({
      state: 'failed',
      found: NOTHING_FOUND,
      errorMessage: 'failed',
    });
  });
});
