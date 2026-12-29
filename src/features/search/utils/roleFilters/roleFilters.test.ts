import { describe, expect, it } from 'vitest';
import { collectRoles } from '@/core/domain/roles';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { makeRoleStatus, makeDay, makeMatch } from '@/test/dayFixture';
import { ALL, INITIAL_FILTERS, INITIAL_SORT } from '@/features/search/constants';
import type { Sort } from '@/features/search/types';
import { filterRoles, matchesStatusFilter, nextSort, sortRoles } from './index';
import { toListedRoleRows } from '@/features/search/utils/searchRows';

const noSalary = makeMatch({
  title: 'No salary',
  identity: { company: 'nosalary', tokens: ['frontend'], levels: ['senior'] },
  salary_from: null,
  contracts: [],
  work_mode: 'hybrid',
  cities: ['Kraków'],
});
const lowSalary = makeMatch({
  title: 'Low salary',
  identity: { company: 'lowsalary', tokens: ['frontend'], levels: ['senior'] },
  salary_from: 15000,
  contracts: ['B2B 15 000 PLN/mo'],
});
const highSalary = makeMatch({
  title: 'High salary',
  identity: { company: 'highsalary', tokens: ['frontend'], levels: ['senior'] },
  salary_from: 30000,
  contracts: ['B2B 30 000 PLN/mo'],
});
const roles = toListedRoleRows(
  collectRoles([makeDay({ matches: [noSalary, lowSalary, highSalary] })]),
);

describe('sortRoles', () => {
  it('sorts by salary with a missing salary last, whichever way', () => {
    const ascending: Sort = { column: 'salary', direction: 'ascending' };
    const descending: Sort = { column: 'salary', direction: 'descending' };

    expect(sortRoles(roles, ascending, {}).map(({ title }) => title)).toEqual([
      'Low salary',
      'High salary',
      'No salary',
    ]);
    expect(sortRoles(roles, descending, {}).map(({ title }) => title)).toEqual([
      'High salary',
      'Low salary',
      'No salary',
    ]);
  });

  it('sorts by title in both directions', () => {
    const ascending: Sort = { column: 'title', direction: 'ascending' };
    const descending: Sort = { column: 'title', direction: 'descending' };

    expect(sortRoles(roles, ascending, {}).map(({ title }) => title)).toEqual([
      'High salary',
      'Low salary',
      'No salary',
    ]);
    expect(sortRoles(roles, descending, {}).map(({ title }) => title)).toEqual([
      'No salary',
      'Low salary',
      'High salary',
    ]);
  });

  it('sorts by time in status with the longest waiting first, and a role without a status last', () => {
    const keyOf = (title: string): string => roles.find((role) => role.title === title)?.key ?? '';
    const roleStatuses: RoleStatuses = {
      [keyOf('Low salary')]: makeRoleStatus({
        status: 'applied',
        since: '2026-12-01T10:00:00.000Z',
      }),
      [keyOf('High salary')]: makeRoleStatus({
        status: 'saved',
        since: '2026-12-10T10:00:00.000Z',
      }),
      [keyOf('No salary')]: {
        status: null,
        note: 'call on Friday',
        updated: '2026-12-01T10:00:00.000Z',
      },
    };
    const ascending: Sort = { column: 'statusSince', direction: 'ascending' };
    const descending: Sort = { column: 'statusSince', direction: 'descending' };

    expect(sortRoles(roles, ascending, roleStatuses).map(({ title }) => title)).toEqual([
      'Low salary',
      'High salary',
      'No salary',
    ]);
    expect(sortRoles(roles, descending, roleStatuses).map(({ title }) => title)).toEqual([
      'High salary',
      'Low salary',
      'No salary',
    ]);
  });
});

describe('nextSort', () => {
  it('sorts a new column ascending and flips the current one', () => {
    expect(nextSort(INITIAL_SORT, 'salary')).toEqual({ column: 'salary', direction: 'ascending' });

    const ascendingSalary: Sort = { column: 'salary', direction: 'ascending' };

    expect(nextSort(ascendingSalary, 'salary')).toEqual({
      column: 'salary',
      direction: 'descending',
    });
  });
});

describe('filterRoles', () => {
  it('keeps every role for the initial filters', () => {
    expect(filterRoles(roles, INITIAL_FILTERS, {})).toHaveLength(3);
  });

  it('narrows by words, board, and mode', () => {
    expect(
      filterRoles(roles, { ...INITIAL_FILTERS, query: 'high' }, {}).map(({ title }) => title),
    ).toEqual(['High salary']);
    expect(
      filterRoles(roles, { ...INITIAL_FILTERS, mode: 'hybrid' }, {}).map(({ title }) => title),
    ).toEqual(['No salary']);
    expect(filterRoles(roles, { ...INITIAL_FILTERS, board: 'No Fluff Jobs' }, {})).toEqual([]);
  });
});

describe('matchesStatusFilter', () => {
  it('tells "any", "not set" and one status apart', () => {
    expect(matchesStatusFilter(null, ALL)).toBe(true);
    expect(matchesStatusFilter(null, 'none')).toBe(true);
    expect(matchesStatusFilter('applied', 'none')).toBe(false);
    expect(matchesStatusFilter('applied', 'applied')).toBe(true);
    expect(matchesStatusFilter('saved', 'applied')).toBe(false);
  });
});
