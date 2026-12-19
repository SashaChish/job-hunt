import { describe, expect, it } from 'vitest';
import { makeMatch } from '@/core/schemas/dayFixture';
import {
  formatCvMatch,
  formatSalary,
  formatWorkMode,
  matchRatio,
  workModeKind,
} from './formatRole';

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
