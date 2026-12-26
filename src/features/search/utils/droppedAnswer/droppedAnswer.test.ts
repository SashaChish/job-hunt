import { describe, expect, it } from 'vitest';
import { answerFor, NOTHING_FOUND, type DroppedAnswer } from './index';

const answer: DroppedAnswer = {
  query: 'react',
  found: { rows: [], totalCount: 3 },
  errorMessage: '',
};

describe('answerFor', () => {
  it('shows the answer to the same query', () => {
    expect(answerFor(answer, 'react')).toEqual({ found: answer.found, errorMessage: '' });
  });

  it('shows the error of the same query', () => {
    const failed: DroppedAnswer = { ...answer, found: NOTHING_FOUND, errorMessage: 'failed' };
    expect(answerFor(failed, 'react').errorMessage).toBe('failed');
  });

  it('shows nothing for another query while its answer is awaited', () => {
    expect(answerFor(answer, 'reacts')).toEqual({ found: NOTHING_FOUND, errorMessage: '' });
  });

  it('shows nothing before any answer', () => {
    expect(answerFor(null, 'react').found).toBe(NOTHING_FOUND);
  });
});
