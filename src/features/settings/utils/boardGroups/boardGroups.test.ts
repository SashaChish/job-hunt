import { describe, expect, it } from 'vitest';
import { CAREER_BOARDS, COMPANY_BOARDS, SEARCH_BOARDS } from '@/core/schemas/boards';
import { makeCareerCompany } from '@/test/careerCompanyFixture';
import { boardGroups } from './index';

describe('boardGroups', () => {
  it('lists every board once, in the group of its kind', () => {
    const groups = boardGroups([], []);

    expect(groups.map(({ id }) => id)).toEqual(['search', 'career', 'company']);
    expect(groups.map(({ boards }) => boards.length)).toEqual([
      SEARCH_BOARDS.length,
      CAREER_BOARDS.length,
      COMPANY_BOARDS.length,
    ]);
  });

  it('marks a switched-off board off and sums up the companies of a career page', () => {
    const groups = boardGroups(['Greenhouse'], [makeCareerCompany()]);
    const greenhouse = groups
      .flatMap(({ boards }) => boards)
      .find(({ key }) => key === 'greenhouse');

    expect(greenhouse).toMatchObject({ isOn: false, summary: 'Off. 1 followed' });
  });
});
