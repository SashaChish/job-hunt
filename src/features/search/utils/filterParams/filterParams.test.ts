import { describe, expect, it } from 'vitest';
import { INITIAL_FILTERS, INITIAL_PAGE } from '@/features/search/constants';
import type { RowFilters } from '@/features/search/types';
import { filtersFromParams, filtersToParams, pageFromParams } from './index';

const BOARDS = ['Ashby', 'No Fluff Jobs'];

describe('filtersToParams', () => {
  it('writes nothing for the defaults', () => {
    expect(filtersToParams(INITIAL_FILTERS, INITIAL_PAGE).toString()).toBe('');
  });

  it('writes only what differs', () => {
    const filters: RowFilters = { ...INITIAL_FILTERS, query: 'react dev', status: 'none' };
    expect(filtersToParams(filters, INITIAL_PAGE).toString()).toBe('q=react+dev&status=none');
  });

  it('writes the page from the second one on, after the filters', () => {
    expect(filtersToParams(INITIAL_FILTERS, 2).toString()).toBe('page=2');
    const filters: RowFilters = { ...INITIAL_FILTERS, query: 'react' };
    expect(filtersToParams(filters, 3).toString()).toBe('q=react&page=3');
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
    expect(filtersFromParams(filtersToParams(filters, INITIAL_PAGE), BOARDS)).toEqual(filters);
  });

  it('falls back to the default for a value it does not know', () => {
    const params = new URLSearchParams('board=Gone&mode=moon&status=lost');
    expect(filtersFromParams(params, BOARDS)).toEqual(INITIAL_FILTERS);
  });
});

describe('pageFromParams', () => {
  it('reads the first page from an empty address, and a written page back', () => {
    expect(pageFromParams(new URLSearchParams())).toBe(INITIAL_PAGE);
    expect(pageFromParams(filtersToParams(INITIAL_FILTERS, 3))).toBe(3);
  });

  it('answers the first page for a value that is no page', () => {
    const values = ['abc', '', '0', '-2', '2.5'];
    for (const value of values) {
      expect(pageFromParams(new URLSearchParams({ page: value }))).toBe(INITIAL_PAGE);
    }
  });
});
