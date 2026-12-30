import { describe, expect, it } from 'vitest';
import { countOf, pluralOf } from './index';

describe('plural', () => {
  it('takes the singular for one and the plural for any other count', () => {
    expect(pluralOf(1, 'has', 'have')).toBe('has');
    expect(pluralOf(0, 'has', 'have')).toBe('have');
    expect(pluralOf(2, 'has', 'have')).toBe('have');
  });

  it('puts the count before the word', () => {
    expect(countOf(1, 'match', 'matches')).toBe('1 match');
    expect(countOf(3, 'match', 'matches')).toBe('3 matches');
  });
});
