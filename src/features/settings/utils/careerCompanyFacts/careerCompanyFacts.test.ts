import { describe, expect, it } from 'vitest';
import { makeCareerCompany } from '@/test/careerCompanyFixture';
import { checkedWhen, foundWhere, roleCounts } from './index';

describe('the facts of a company', () => {
  it('counts the open roles and those that fit, and nothing before a check or for a page gone', () => {
    expect(roleCounts(makeCareerCompany())).toBe('12 open · 2 fit the role');
    expect(roleCounts(makeCareerCompany({ openRoles: null, fittingRoles: null }))).toBeNull();
    expect(
      roleCounts(makeCareerCompany({ openRoles: 0, goneAt: '2026-12-27T08:00:00.000Z' })),
    ).toBeNull();
  });

  it('says when the page was checked', () => {
    const now = new Date('2026-12-28T12:00:00');
    expect(checkedWhen(makeCareerCompany({ checkedAt: null }), now)).toBe('Not checked yet');
    expect(
      checkedWhen(
        makeCareerCompany({ checkedAt: new Date('2026-12-28T09:00:00').toISOString() }),
        now,
      ),
    ).toBe('Checked today');
    expect(
      checkedWhen(
        makeCareerCompany({ checkedAt: new Date('2026-12-25T09:00:00').toISOString() }),
        now,
      ),
    ).toBe('Checked 3 days ago');
  });

  it('names the board a proposal was seen on, and nothing for one the owner added', () => {
    expect(foundWhere(makeCareerCompany({ foundVia: 'JustJoin.it' }))).toBe('Seen on JustJoin.it');
    expect(foundWhere(makeCareerCompany())).toBeNull();
  });
});
