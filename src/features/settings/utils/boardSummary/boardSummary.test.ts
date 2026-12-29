import { describe, expect, it } from 'vitest';
import { boardOf } from '@/core/schemas/boards';
import { makeCareerCompany } from '@/test/careerCompanyFixture';
import { boardSummary } from './index';

const board = (key: string) => {
  const found = boardOf(key);
  if (found === undefined) throw new Error(`There is no board ${key}.`);
  return found;
};

describe('boardSummary', () => {
  it('says what a run takes from the General tab for a board that is asked for the words of the role', () => {
    const summaryOf = (key: string): string => boardSummary(board(key), [], true);
    expect(summaryOf('nofluffjobs')).toBe('Role words and levels');
    expect(summaryOf('justjoin')).toBe('Role words');
    expect(summaryOf('solidjobs')).toBe('Every IT role');
    expect(summaryOf('bulldogjob')).toBe('Role words and levels');
    expect(summaryOf('pracuj')).toBe('Role words');
    expect(summaryOf('theprotocol')).toBe('Role words');
    expect(summaryOf('luxoft')).toBe('Role words');
    expect(summaryOf('onlyfrontendjobs')).toBe('Frontend feed');
  });

  it('counts the companies of a career page that are followed, proposed and gone, and only its own', () => {
    const companies = [
      makeCareerCompany({ token: 'gitlab' }),
      makeCareerCompany({ token: 'acme', goneAt: '2026-12-27T08:00:00.000Z' }),
      makeCareerCompany({ token: 'docplanner', state: 'proposed' }),
      makeCareerCompany({ token: 'boxinc', state: 'hidden' }),
      makeCareerCompany({ board: 'lever', token: 'swingdev' }),
    ];

    expect(boardSummary(board('greenhouse'), companies, true)).toBe(
      '2 followed · 1 proposed · 1 gone',
    );
    expect(boardSummary(board('lever'), companies, true)).toBe('1 followed');
    expect(boardSummary(board('ashby'), companies, true)).toBe('0 followed');
  });

  it('says first that a board is switched off', () => {
    expect(boardSummary(board('bulldogjob'), [], false)).toBe('Off. Role words and levels');
    expect(boardSummary(board('ashby'), [], false)).toBe('Off. 0 followed');
  });
});
