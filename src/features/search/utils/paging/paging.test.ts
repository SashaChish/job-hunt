import { describe, expect, it } from 'vitest';
import { ROWS_PER_PAGE } from '@/features/search/constants';
import { clampPage, listedRolesNote, pageCountOf, pageRows } from './index';

const TOTAL = 28;

describe('pageCountOf', () => {
  it('counts a page for every ten rows and one for what is left', () => {
    expect(pageCountOf(0)).toBe(0);
    expect(pageCountOf(ROWS_PER_PAGE)).toBe(1);
    expect(pageCountOf(TOTAL)).toBe(3);
  });
});

describe('clampPage', () => {
  it('keeps a page that holds rows', () => {
    expect(clampPage(2, TOTAL)).toBe(2);
  });

  it('returns a page past the end to the last one that holds rows', () => {
    expect(clampPage(99, TOTAL)).toBe(3);
  });

  it('brings a page under the first, a fraction and a page of an empty list back to the first', () => {
    expect(clampPage(0, TOTAL)).toBe(1);
    expect(clampPage(-3, TOTAL)).toBe(1);
    expect(clampPage(2.5, TOTAL)).toBe(2);
    expect(clampPage(4, 0)).toBe(1);
  });
});

describe('listedRolesNote', () => {
  it('counts the rows of the page and of the list when several pages hold them', () => {
    expect(listedRolesNote(TOTAL, 1, TOTAL)).toBe('1–10 of 28 listed roles');
    expect(listedRolesNote(TOTAL, 3, TOTAL)).toBe('21–28 of 28 listed roles');
    expect(listedRolesNote(14, 2, TOTAL)).toBe('11–14 of 14 listed roles');
    expect(listedRolesNote(16, 1, TOTAL)).toBe('1–10 of 16 listed roles');
  });

  it('counts every listed role when one page holds them all', () => {
    expect(listedRolesNote(6, 1, TOTAL)).toBe('6 of 28 listed roles');
    expect(listedRolesNote(0, 1, TOTAL)).toBe('0 of 28 listed roles');
    expect(listedRolesNote(ROWS_PER_PAGE, 1, TOTAL)).toBe('10 of 28 listed roles');
    expect(listedRolesNote(ROWS_PER_PAGE, 1, ROWS_PER_PAGE)).toBe('10 of 10 listed roles');
  });
});

describe('pageRows', () => {
  const rows = Array.from({ length: ROWS_PER_PAGE + 3 }, (_, index) => index);

  it('takes the rows of one page', () => {
    expect(pageRows(rows, 1)).toEqual(rows.slice(0, ROWS_PER_PAGE));
    expect(pageRows(rows, 2)).toEqual(rows.slice(ROWS_PER_PAGE));
  });

  it('gives nothing for a page past the last', () => {
    expect(pageRows(rows, 3)).toEqual([]);
  });
});
