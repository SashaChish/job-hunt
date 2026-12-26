import { describe, expect, it } from 'vitest';
import { INITIAL_FILTERS } from '@/features/search/constants';
import type { RowFilters } from '@/features/search/types';
import { filtersFromParams, filtersToParams } from './index';

const BOARDS = ['Ashby', 'No Fluff Jobs'];

describe('filtersToParams', () => {
  it('writes nothing for the defaults', () => {
    expect(filtersToParams(INITIAL_FILTERS).toString()).toBe('');
  });

  it('writes only what differs', () => {
    const filters: RowFilters = { ...INITIAL_FILTERS, query: 'react dev', status: 'none' };
    expect(filtersToParams(filters).toString()).toBe('q=react+dev&status=none');
  });
});

describe('filtersFromParams', () => {
  it('reads the defaults from an empty address', () => {
    expect(filtersFromParams(new URLSearchParams(), BOARDS)).toEqual(INITIAL_FILTERS);
  });

  it('gives back what was written', () => {
    const filters: RowFilters = {
      query: 'react & vue',
      board: 'Ashby',
      mode: 'remote',
      status: 'applied',
    };
    expect(filtersFromParams(filtersToParams(filters), BOARDS)).toEqual(filters);
  });

  it('falls back to the default for a value it does not know', () => {
    const params = new URLSearchParams('board=Gone&mode=moon&status=lost');
    expect(filtersFromParams(params, BOARDS)).toEqual(INITIAL_FILTERS);
  });
});
