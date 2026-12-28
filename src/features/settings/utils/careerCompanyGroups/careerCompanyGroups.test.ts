import { describe, expect, it } from 'vitest';
import { makeCareerCompany } from '@/test/careerCompanyFixture';
import { careerCompanyGroups } from './index';

const tokensOf = (companies: readonly { token: string }[]): string[] =>
  companies.map(({ token }) => token);

describe('careerCompanyGroups', () => {
  it('splits the companies of one board by state, followed and hidden by name', () => {
    const groups = careerCompanyGroups(
      [
        makeCareerCompany({ token: 'zeta', name: 'Zeta' }),
        makeCareerCompany({ token: 'alpha', name: 'alpha' }),
        makeCareerCompany({ token: 'hidden-b', name: 'B', state: 'hidden' }),
        makeCareerCompany({ token: 'hidden-a', name: 'A', state: 'hidden' }),
        makeCareerCompany({ board: 'lever', token: 'elsewhere' }),
      ],
      'greenhouse',
    );

    expect(tokensOf(groups.followed)).toEqual(['alpha', 'zeta']);
    expect(tokensOf(groups.proposed)).toEqual([]);
    expect(tokensOf(groups.hidden)).toEqual(['hidden-a', 'hidden-b']);
  });

  it('puts first the proposals with the most roles that fit, then the most open, then the newest, and an unchecked one last', () => {
    const proposed = (token: string, overrides: Parameters<typeof makeCareerCompany>[0]) =>
      makeCareerCompany({ token, name: token, state: 'proposed', ...overrides });

    const groups = careerCompanyGroups(
      [
        proposed('unchecked', { openRoles: null, fittingRoles: null }),
        proposed('two-fit', { fittingRoles: 2, openRoles: 3 }),
        proposed('one-fit-many', { fittingRoles: 1, openRoles: 40 }),
        proposed('one-fit-old', {
          fittingRoles: 1,
          openRoles: 5,
          foundAt: '2026-12-01T00:00:00.000Z',
        }),
        proposed('one-fit-new', {
          fittingRoles: 1,
          openRoles: 5,
          foundAt: '2026-12-25T00:00:00.000Z',
        }),
      ],
      'greenhouse',
    );

    expect(tokensOf(groups.proposed)).toEqual([
      'two-fit',
      'one-fit-many',
      'one-fit-new',
      'one-fit-old',
      'unchecked',
    ]);
  });
});
