import { describe, expect, it } from 'vitest';
import { makeDay } from '@/test/dayFixture';
import { daySummary } from './index';

describe('daySummary', () => {
  it('counts the postings checked and the titles ignored', () => {
    expect(daySummary(makeDay())).toEqual([
      '100 new postings checked.',
      'Another 10 roles with other titles were ignored.',
    ]);
  });

  it('names a first run', () => {
    expect(daySummary(makeDay({ first_run: true, other_titles: 0 }))).toEqual([
      'First run: all currently open matches.',
      '100 new postings checked.',
    ]);
  });

  it('leaves out the count of other titles when the day lists the roles the title rule dropped', () => {
    const day = makeDay({
      rejected: [
        {
          source: 'Ashby',
          title: 'Backend Engineer',
          company: 'Trading212',
          contracts: [],
          reason: 'title names no looked-for role',
          url: 'https://example.com/backend',
          stage: 'title',
        },
      ],
    });

    expect(daySummary(day)).toEqual(['100 new postings checked.']);
  });
});
