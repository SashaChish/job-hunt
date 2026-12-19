import { describe, expect, it } from 'vitest';
import { makeDay, makeMatch } from '@/test/dayFixture';
import { calendarDays, summarizeBoardYield, summarizeDay } from './summaries';

describe('summarizeDay', () => {
  it('counts what the day found', () => {
    const day = makeDay({
      matches: [
        makeMatch(),
        makeMatch({ salary_from: null, contracts: [] }),
        makeMatch({ salary_from: null, contracts: [] }),
      ],
      checked: 120,
      other_titles: 40,
    });
    const rejectedCounts = new Map([
      [
        '2026-12-15',
        new Map([
          ['Ashby', 2],
          ['JustJoin.it', 1],
        ]),
      ],
      ['2026-12-14', new Map([['Ashby', 5]])],
    ]);

    expect(summarizeDay(day, rejectedCounts)).toEqual({
      date: '2026-12-15',
      stated: 1,
      unstated: 2,
      rejected: 3,
      checked: 120,
      otherTitles: 40,
      boardsRead: 1,
      boardsUnread: 1,
      warnings: 0,
    });
  });

  it('counts no filtered-out role on a day that has none', () => {
    expect(summarizeDay(makeDay(), new Map()).rejected).toBe(0);
  });
});

describe('summarizeBoardYield', () => {
  const older = makeDay({
    date: '2026-12-14',
    boards: [{ name: 'Ashby', listings: 10, fresh: 40, notes: ['slow'] }],
    unread: [],
    matches: [
      makeMatch({
        links: [
          ['Ashby', 'https://example.com/a'],
          ['JustJoin.it', 'https://example.com/b'],
        ],
      }),
    ],
  });
  const newer = makeDay();
  /** The filtered-out roles of both days, and of a day that is not given, which is left out. */
  const rejectedCounts = new Map([
    ['2026-12-15', new Map([['Ashby', 1]])],
    ['2026-12-14', new Map([['Ashby', 1]])],
    ['2026-12-13', new Map([['Ashby', 7]])],
  ]);

  it('adds up what each board gave over every day and takes the listings from the latest run', () => {
    expect(summarizeBoardYield([newer, older], rejectedCounts)).toEqual([
      { name: 'Ashby', listings: 10, newPostings: 40, filteredOut: 2, matches: 1, problem: null },
      {
        name: 'JustJoin.it',
        listings: 50,
        newPostings: 9,
        filteredOut: 0,
        matches: 2,
        problem: null,
      },
      {
        name: 'theprotocol.it',
        listings: 0,
        newPostings: 0,
        filteredOut: 0,
        matches: 0,
        problem: '403',
      },
    ]);
  });

  it('counts a role once for each board it was found on', () => {
    const justJoin = summarizeBoardYield([newer, older], rejectedCounts).find(
      (board) => board.name === 'JustJoin.it',
    );

    expect(justJoin?.matches).toBe(2);
  });

  it('returns nothing before the first run', () => {
    expect(summarizeBoardYield([], rejectedCounts)).toEqual([]);
  });
});

describe('calendarDays', () => {
  it('lists every day, gaps included, oldest first', () => {
    expect(calendarDays('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('returns one day when first and last are the same', () => {
    expect(calendarDays('2026-12-15', '2026-12-15')).toEqual(['2026-12-15']);
  });
});
