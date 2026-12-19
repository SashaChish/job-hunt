import { describe, expect, it } from 'vitest';
import { REJECTED_SEARCH_LIMIT } from '@/core/constants/limits';
import { collectDroppedRoles } from '@/core/domain/roles';
import { makeDay } from '@/core/schemas/dayFixture';
import { findDroppedRoles, toDroppedRoleRows } from './searchRows';

describe('toDroppedRoleRows', () => {
  it('carries the reason and the link of each role', () => {
    const [row] = toDroppedRoleRows(collectDroppedRoles([makeDay()]));

    expect(row).toEqual({
      id: '2026-12-15#0',
      title: 'Mid Frontend Engineer',
      company: 'Trading212',
      reason: 'level is Mid',
      url: 'https://example.com/mid',
      date: '2026-12-15',
    });
  });

  it('has no link for a role stored before links were kept', () => {
    const olderDay = makeDay({
      rejected: [
        {
          source: 'Ashby',
          title: 'Frontend Engineer',
          company: 'Legora',
          contracts: [],
          reason: 'onsite',
        },
      ],
    });

    const [row] = toDroppedRoleRows(collectDroppedRoles([olderDay]));

    expect(row?.url).toBeNull();
  });
});

describe('findDroppedRoles', () => {
  const rows = toDroppedRoleRows(collectDroppedRoles([makeDay(), makeDay({ date: '2026-12-14' })]));

  it('finds the filtered-out roles that match the query, newest first', () => {
    const found = findDroppedRoles(rows, 'trading');

    expect(found.totalCount).toBe(2);
    expect(found.rows.map(({ date }) => date)).toEqual(['2026-12-15', '2026-12-14']);
  });

  it('matches nothing for a query of one letter or less', () => {
    expect(findDroppedRoles(rows, 't')).toEqual({ rows: [], totalCount: 0 });
    expect(findDroppedRoles(rows, '  ')).toEqual({ rows: [], totalCount: 0 });
  });

  it('shows at most the limit and still counts the rest', () => {
    const first = rows[0] ?? {
      id: '',
      title: '',
      company: '',
      reason: '',
      url: null,
      date: '2026-12-15',
    };
    const many = Array.from({ length: REJECTED_SEARCH_LIMIT + 5 }, (_unused, index) => ({
      ...first,
      title: `Role ${index}`,
    }));

    const found = findDroppedRoles(many, 'role');

    expect(found.rows).toHaveLength(REJECTED_SEARCH_LIMIT);
    expect(found.totalCount).toBe(REJECTED_SEARCH_LIMIT + 5);
  });
});
