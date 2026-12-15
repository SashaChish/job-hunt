import { describe, expect, it } from 'vitest';
import { matchesQuery } from './search';

describe('matchesQuery', () => {
  it('ignores case and extra spaces', () => {
    expect(matchesQuery('  netguru   SENIOR ', 'Senior Frontend Developer', 'Netguru')).toBe(true);
  });

  it('needs every word, but each can be in any field', () => {
    expect(matchesQuery('netguru react', 'Senior Frontend Developer', 'Netguru')).toBe(false);
    expect(matchesQuery('trading engineer', 'Mid Frontend Engineer', 'Trading212')).toBe(true);
  });

  it('matches everything for an empty query', () => {
    expect(matchesQuery('', 'Any role', 'Any company')).toBe(true);
  });
});
