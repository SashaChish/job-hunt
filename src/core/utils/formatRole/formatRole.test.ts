import { describe, expect, it } from 'vitest';
import { makeMatch } from '@/test/dayFixture';
import {
  formatCvMatch,
  formatSalary,
  formatWorkMode,
  matchFacts,
  matchRatio,
  workModeKind,
} from './index';

describe('salary and mode', () => {
  it('joins the contracts and names a missing salary', () => {
    expect(formatSalary(['UoP 18 000–22 000 PLN/mo', 'B2B 25 000 PLN/mo'])).toBe(
      'UoP 18 000–22 000 PLN/mo; B2B 25 000 PLN/mo',
    );
    expect(formatSalary([])).toBe('salary not disclosed');
  });

  it('formats the work mode like the PDF does', () => {
    expect(formatWorkMode('remote', ['Kraków'])).toBe('remote');
    expect(formatWorkMode('hybrid', ['Kraków', 'Warszawa'])).toBe('hybrid: Kraków, Warszawa');
    expect(formatWorkMode(null, [])).toBe('on-site');
    expect(formatWorkMode('office', ['Kraków'])).toBe('office: Kraków');
  });

  it('sorts the work modes into three kinds', () => {
    expect(workModeKind('remote')).toBe('remote');
    expect(workModeKind('hybrid')).toBe('hybrid');
    expect(workModeKind('office')).toBe('on-site');
    expect(workModeKind(null)).toBe('on-site');
  });
});

describe('CV match', () => {
  it('gives the ratio and the missing skills', () => {
    expect(formatCvMatch(makeMatch())).toBe('2/3; missing: Playwright');
    expect(matchRatio(makeMatch())).toBeCloseTo(2 / 3);
  });

  it('gives only the ratio when nothing is missing', () => {
    expect(formatCvMatch(makeMatch({ missing: [] }))).toBe('2/2');
    expect(matchRatio(makeMatch({ missing: [] }))).toBe(1);
  });

  it('says unknown when there is nothing to count', () => {
    const match = makeMatch({ matched: [], missing: [] });

    expect(formatCvMatch(match)).toBe('unknown');
    expect(matchRatio(match)).toBeNull();
  });
});

describe('facts of a card', () => {
  it('lists the board, mode, salary, date and CV match, then the notes', () => {
    expect(matchFacts(makeMatch({ notes: ['ad in Polish'] }))).toEqual([
      'JustJoin.it',
      'remote',
      'B2B 20 000–25 000 PLN/mo',
      'posted 15 Dec 2026',
      'CV match 2/3; missing: Playwright',
      'ad in Polish',
    ]);
  });

  it('leaves out a note that repeats the posted date, which some boards also write as a note', () => {
    const facts = matchFacts(makeMatch({ notes: ['posted 15 Dec 2026', 'ad in Polish'] }));

    expect(facts.filter((fact) => fact === 'posted 15 Dec 2026')).toHaveLength(1);
    expect(facts.at(-1)).toBe('ad in Polish');
  });

  it('keeps a posted note when the role has no date of its own', () => {
    expect(matchFacts(makeMatch({ posted_on: null, notes: ['posted 15 Dec 2026'] }))).toEqual([
      'JustJoin.it',
      'remote',
      'B2B 20 000–25 000 PLN/mo',
      'CV match 2/3; missing: Playwright',
      'posted 15 Dec 2026',
    ]);
  });
});
