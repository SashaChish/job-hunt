import { describe, expect, it } from 'vitest';
import { makeDay, makeMatch } from '@/core/schemas/dayFixture';
import { collectRoles } from './roles';
import { byReportOrder, newestRoleFirst } from './reportOrder';

describe('byReportOrder', () => {
  it('puts the best CV match first, then the higher salary', () => {
    const ordered = [
      makeMatch({ title: 'Lower salary', matched: ['React'], missing: [], salary_from: 15000 }),
      makeMatch({
        title: 'Weaker match',
        matched: ['React'],
        missing: ['Playwright'],
        salary_from: 30000,
      }),
      makeMatch({
        title: 'Best',
        matched: ['React', 'TypeScript'],
        missing: [],
        salary_from: 25000,
      }),
    ].toSorted(byReportOrder);

    expect(ordered.map(({ title }) => title)).toEqual(['Best', 'Lower salary', 'Weaker match']);
  });
});

describe('newestRoleFirst', () => {
  it('puts the latest day first, and inside a day the order of the report', () => {
    const roles = collectRoles([
      makeDay({
        matches: [
          makeMatch({
            title: 'Old day',
            identity: { company: 'older', tokens: ['frontend'], levels: ['senior'] },
          }),
        ],
        date: '2026-12-14',
      }),
      makeDay({
        date: '2026-12-15',
        matches: [
          makeMatch({
            title: 'Weaker',
            matched: ['React'],
            identity: { company: 'weaker', tokens: ['frontend'], levels: ['senior'] },
          }),
          makeMatch({
            title: 'Stronger',
            matched: ['React', 'TypeScript'],
            identity: { company: 'stronger', tokens: ['frontend'], levels: ['senior'] },
          }),
        ],
      }),
    ]);

    expect(roles.toSorted(newestRoleFirst).map(({ match }) => match.title)).toEqual([
      'Stronger',
      'Weaker',
      'Old day',
    ]);
  });
});
