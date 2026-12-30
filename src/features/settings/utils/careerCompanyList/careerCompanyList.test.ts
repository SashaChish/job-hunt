import { describe, expect, it } from 'vitest';
import { makeCareerCompany } from '@/test/careerCompanyFixture';
import { withCompany } from './index';

describe('withCompany', () => {
  const gitlab = makeCareerCompany();
  const swingdev = makeCareerCompany({ board: 'lever', token: 'swingdev', name: 'SwingDev' });

  it('replaces the company of the same board and token in its place', () => {
    const hidden = makeCareerCompany({ state: 'hidden' });

    expect(withCompany([gitlab, swingdev], hidden)).toEqual([hidden, swingdev]);
  });

  it('adds a company that is not in the list yet', () => {
    expect(withCompany([gitlab], swingdev)).toEqual([gitlab, swingdev]);
  });

  it('keeps a token of another board apart', () => {
    const leverGitlab = makeCareerCompany({ board: 'lever' });

    expect(withCompany([gitlab], leverGitlab)).toEqual([gitlab, leverGitlab]);
  });
});
