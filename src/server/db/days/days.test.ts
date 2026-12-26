import { describe, expect, it, vi } from 'vitest';
import { makeDay, makeMatch } from '@/test/dayFixture';
import { REJECTED_SEARCH_LIMIT } from '@/core/constants/limits';
import { collectRoles } from '@/core/domain/roles';
import { summarizeBoardYield, summarizeDay } from '@/core/domain/summaries';
import { dayHeadSchema, type Day, type Rejected } from '@/core/schemas/daySchema';
import {
  adjacentDates,
  countRejectedByDayAndBoard,
  isCalendarDate,
  loadDay,
  loadDayHeads,
  searchRejections,
} from './index';
import { insertRun } from '@/test/storedRuns';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';

const database = ownTestDatabase();

const OTHER_USER_ID = '11111111-2222-3333-4444-555555555555';

const fixture = makeDay();
const FIXTURE_MATCH = fixture.matches[0];
const FIXTURE_DROP = fixture.rejected[0];
if (FIXTURE_MATCH === undefined || FIXTURE_DROP === undefined)
  throw new Error('The fixture holds a match and a filtered-out role.');

const clockTimeOf = (moment: string): string => {
  const date = new Date(moment);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

/** A role found on Greenhouse, without a stated salary or level. */
const BOX_ROLE = makeMatch({
  source: 'Greenhouse',
  title: 'Frontend Engineer',
  company: 'Box',
  contracts: [],
  salary_from: null,
  seniorities: [],
  links: [['Greenhouse', 'https://example.com/box']],
  identity: { company: 'box', tokens: ['frontend'], levels: [] },
});
/** The same role on another board, with more title words: the fold of one day takes it for BOX_ROLE. */
const BOX_ROLE_WIDER = makeMatch({
  ...BOX_ROLE,
  source: 'Ashby',
  links: [['Ashby', 'https://example.com/box-wider']],
  identity: { company: 'box', tokens: ['frontend', 'engineer'], levels: ['senior'] },
});
/** BOX_ROLE found again on a later day, on another board. */
const BOX_ROLE_AGAIN = makeMatch({
  ...BOX_ROLE,
  source: 'Ashby',
  links: [['Ashby', 'https://example.com/box-again']],
});
const LOST_ROLE = makeMatch({
  company: 'Lost',
  identity: { company: 'lost', tokens: ['frontend'], levels: [] },
});

const ANGULAR_DROP: Rejected = {
  source: 'JustJoin.it',
  title: 'Angular Developer',
  company: 'Comarch',
  contracts: [],
  reason: 'title has angular',
};
const ONSITE_DROP: Rejected = {
  source: 'Ashby',
  title: 'Senior Frontend Engineer',
  company: 'Legora',
  contracts: [],
  reason: 'onsite',
  url: 'https://example.com/legora',
};
const STALE_DROP: Rejected = {
  ...FIXTURE_DROP,
  reason: 'posted 1 Dec 2026 (more than 10 days ago)',
};
const LOST_DROP: Rejected = {
  source: 'Ashby',
  title: 'Lost Frontend Role',
  company: 'Lost',
  contracts: [],
  reason: 'onsite',
};

/**
 * Three days of one person with the cases the fold decides: a role found again on the same day and on another, a
 * filtered-out role found again, boards read in two runs, a failed run, and a run of another person.
 */
const seedHistory = async (): Promise<void> => {
  await emptyTables(database.pool);
  await database.pool.query('insert into users (id) values ($1) on conflict do nothing', [
    OTHER_USER_ID,
  ]);
  await insertRun(database.pool, {
    day: '2026-12-14',
    startedAt: '2026-12-14T09:00:00+01:00',
    endedAt: '2026-12-14T09:02:00+01:00',
    isFirstRun: true,
    checked: 30,
    otherTitles: 2,
    boards: [{ name: 'JustJoin.it', listings: 50, fresh: 9, notes: [] }],
    matches: [FIXTURE_MATCH],
    rejected: [FIXTURE_DROP, ANGULAR_DROP],
  });
  await insertRun(database.pool, {
    day: '2026-12-15',
    startedAt: '2026-12-15T09:00:00+01:00',
    endedAt: '2026-12-15T09:02:00+01:00',
    checked: 40,
    otherTitles: 3,
    boards: [
      { name: 'Ashby', listings: 10, fresh: 1, notes: [] },
      { name: 'No Fluff Jobs', listings: 19, fresh: 1, notes: ['a page was unreadable'] },
    ],
    unread: [{ board: 'theprotocol.it', reason: 'HTTPError: 403' }],
    matches: [FIXTURE_MATCH, BOX_ROLE],
    rejected: [FIXTURE_DROP, ONSITE_DROP],
  });
  await insertRun(database.pool, {
    day: '2026-12-15',
    startedAt: '2026-12-15T14:00:00+01:00',
    endedAt: '2026-12-15T14:03:00+01:00',
    checked: 12,
    boards: [{ name: 'Ashby', listings: 12, fresh: 2, notes: ['slow'] }],
    matches: [BOX_ROLE_WIDER],
    rejected: [FIXTURE_DROP, STALE_DROP],
  });
  await insertRun(database.pool, {
    day: '2026-12-15',
    startedAt: '2026-12-15T15:00:00+01:00',
    endedAt: '2026-12-15T15:00:30+01:00',
    outcome: 'failed',
    matches: [LOST_ROLE],
    rejected: [LOST_DROP],
  });
  await insertRun(database.pool, {
    day: '2026-12-16',
    startedAt: '2026-12-16T09:00:00+01:00',
    endedAt: '2026-12-16T09:02:00+01:00',
    userId: OTHER_USER_ID,
    matches: [LOST_ROLE],
    rejected: [LOST_DROP],
  });
  await insertRun(database.pool, {
    day: '2026-12-17',
    startedAt: '2026-12-17T09:00:00+01:00',
    endedAt: '2026-12-17T09:01:00+01:00',
    checked: 5,
    matches: [BOX_ROLE_AGAIN],
    rejected: [FIXTURE_DROP],
  });
};

/** The report of 2026-12-15 as foldDay() makes it from its two runs that ended well. */
const FOLDED_DAY: Day = {
  date: '2026-12-15',
  first_run: false,
  matches: [FIXTURE_MATCH, BOX_ROLE],
  rejected: [FIXTURE_DROP, ONSITE_DROP, STALE_DROP],
  other_titles: 3,
  checked: 52,
  boards: [
    { name: 'No Fluff Jobs', listings: 19, fresh: 1, notes: ['a page was unreadable'] },
    { name: 'Ashby', listings: 12, fresh: 3, notes: ['slow'] },
  ],
  warnings: ['Ashby: slow'],
  unread: [],
  updated: clockTimeOf('2026-12-15T14:03:00+01:00'),
};

describe('the reads of the pages, on three days of runs', () => {
  it('folds one date as the rules of a day say', async () => {
    await seedHistory();

    expect(await loadDay(database.pool, OWNER_ID, '2026-12-15')).toEqual({
      date: '2026-12-15',
      day: FOLDED_DAY,
      problem: null,
    });
  });

  it('folds every date without its filtered-out roles, newest first', async () => {
    await seedHistory();

    const { days, dayProblems } = await loadDayHeads(database.pool, OWNER_ID);

    expect(days.map(({ date }) => date)).toEqual(['2026-12-17', '2026-12-15', '2026-12-14']);
    expect(days[1]).toEqual(dayHeadSchema.parse(FOLDED_DAY));
    expect(days[1]).not.toHaveProperty('rejected');
    expect(dayProblems).toEqual([]);
  });

  it('gives every listed role once, newest first, with the links of every day', async () => {
    await seedHistory();

    const { days } = await loadDayHeads(database.pool, OWNER_ID);

    expect(collectRoles(days)).toEqual([
      {
        key: 'box|frontend|',
        match: {
          ...BOX_ROLE_AGAIN,
          links: [
            ['Ashby', 'https://example.com/box-again'],
            ['Greenhouse', 'https://example.com/box'],
          ],
        },
        foundOn: '2026-12-15',
      },
      { key: 'netguru|frontend react|senior', match: FIXTURE_MATCH, foundOn: '2026-12-14' },
    ]);
  });

  it('counts the filtered-out roles of each day and board once', async () => {
    await seedHistory();

    const [{ days }, rejectedCounts] = await Promise.all([
      loadDayHeads(database.pool, OWNER_ID),
      countRejectedByDayAndBoard(database.pool, OWNER_ID),
    ]);

    expect(rejectedCounts).toEqual(
      new Map([
        [
          '2026-12-14',
          new Map([
            ['Ashby', 1],
            ['JustJoin.it', 1],
          ]),
        ],
        ['2026-12-15', new Map([['Ashby', 3]])],
        ['2026-12-17', new Map([['Ashby', 1]])],
      ]),
    );
    expect(days.map((day) => [day.date, summarizeDay(day, rejectedCounts).rejected])).toEqual([
      ['2026-12-17', 1],
      ['2026-12-15', 3],
      ['2026-12-14', 2],
    ]);
    expect(summarizeBoardYield(days, rejectedCounts)).toEqual([
      {
        name: 'JustJoin.it',
        listings: 50,
        newPostings: 9,
        filteredOut: 1,
        matches: 2,
        problem: null,
      },
      {
        name: 'No Fluff Jobs',
        listings: 19,
        newPostings: 1,
        filteredOut: 0,
        matches: 0,
        problem: null,
      },
      { name: 'Ashby', listings: 12, newPostings: 3, filteredOut: 5, matches: 1, problem: null },
    ]);
  });

  it('gives the nearest dates with a run that ended well on either side', async () => {
    await seedHistory();
    await insertRun(database.pool, {
      day: '2026-12-18',
      startedAt: '2026-12-18T09:00:00+01:00',
      outcome: 'failed',
    });

    expect(await adjacentDates(database.pool, OWNER_ID, '2026-12-15')).toEqual({
      older: '2026-12-14',
      newer: '2026-12-17',
    });
    expect(await adjacentDates(database.pool, OWNER_ID, '2026-12-14')).toEqual({
      older: null,
      newer: '2026-12-15',
    });
    expect(await adjacentDates(database.pool, OWNER_ID, '2026-12-17')).toEqual({
      older: '2026-12-15',
      newer: null,
    });
  });

  it('finds the filtered-out roles of every word, once per day, newest first', async () => {
    await seedHistory();
    const search = async (query: string) => {
      const found = await searchRejections(database.pool, OWNER_ID, query);
      return {
        totalCount: found.totalCount,
        rows: found.rows.map(({ date, title, company, reason, url }) => ({
          date,
          title,
          company,
          reason,
          url,
        })),
      };
    };
    const tradingRow = (date: string, reason = FIXTURE_DROP.reason) => ({
      date,
      title: FIXTURE_DROP.title,
      company: FIXTURE_DROP.company,
      reason,
      url: FIXTURE_DROP.url,
    });

    expect(await search('  MID trading ')).toEqual({
      totalCount: 4,
      rows: [
        tradingRow('2026-12-17'),
        tradingRow('2026-12-15'),
        tradingRow('2026-12-15', STALE_DROP.reason),
        tradingRow('2026-12-14'),
      ],
    });
    expect(await search('comarch angular')).toEqual({
      totalCount: 1,
      rows: [
        {
          date: '2026-12-14',
          title: 'Angular Developer',
          company: 'Comarch',
          reason: 'title has angular',
          url: null,
        },
      ],
    });
    expect(await search('lost')).toEqual({ totalCount: 0, rows: [] });
    expect(await search('m')).toEqual({ totalCount: 0, rows: [] });
    expect(await search('  ')).toEqual({ totalCount: 0, rows: [] });
    expect(await search('%%')).toEqual({ totalCount: 0, rows: [] });
    expect(await search('__')).toEqual({ totalCount: 0, rows: [] });
  });

  it('gives each row an id of its own', async () => {
    await seedHistory();

    const { rows } = await searchRejections(database.pool, OWNER_ID, 'engineer');

    expect(rows).toHaveLength(5);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
  });
});

describe('searchRejections', () => {
  it('shows at most the limit and still counts the rest', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      rejected: Array.from({ length: REJECTED_SEARCH_LIMIT + 5 }, (_unused, index) => ({
        ...FIXTURE_DROP,
        title: `Role ${index}`,
      })),
    });

    const found = await searchRejections(database.pool, OWNER_ID, 'role');

    expect(found.rows).toHaveLength(REJECTED_SEARCH_LIMIT);
    expect(found.rows[0]?.title).toBe('Role 0');
    expect(found.totalCount).toBe(REJECTED_SEARCH_LIMIT + 5);
  });

  it('reads a wildcard of the query as the letter it is', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      rejected: [
        { ...FIXTURE_DROP, title: '100% remote Frontend' },
        { ...FIXTURE_DROP, title: 'Frontend 1000 PLN' },
      ],
    });

    const found = await searchRejections(database.pool, OWNER_ID, '0%');

    expect(found.rows.map(({ title }) => title)).toEqual(['100% remote Frontend']);
  });

  it('reads a role stored without a reason as one with an empty reason', async () => {
    await emptyTables(database.pool);
    const runId = await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
    });
    await database.pool.query(
      'insert into rejections (run_id, position, entry) values ($1, 0, $2::jsonb), ($1, 1, $3::jsonb)',
      [
        runId,
        '{"source": "Ashby", "title": "Role without reason", "company": "Acme", "reason": null}',
        '{"source": "Ashby", "title": "Role missing reason", "company": "Acme"}',
      ],
    );

    const found = await searchRejections(database.pool, OWNER_ID, 'role');

    expect(found.rows.map(({ title, reason }) => [title, reason])).toEqual([
      ['Role without reason', ''],
      ['Role missing reason', ''],
    ]);
  });
});

describe('loadDayHeads and loadDay', () => {
  it('find nothing before the first run', async () => {
    await emptyTables(database.pool);

    expect(await loadDayHeads(database.pool, OWNER_ID)).toEqual({ days: [], dayProblems: [] });
    expect(await loadDay(database.pool, OWNER_ID, '2026-12-15')).toBeNull();
    expect(await countRejectedByDayAndBoard(database.pool, OWNER_ID)).toEqual(new Map());
  });

  it('fold every day from its runs, newest first', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-14',
      startedAt: '2026-12-14T09:00:00+01:00',
      endedAt: '2026-12-14T09:02:00+01:00',
      matches: [FIXTURE_MATCH],
      checked: 30,
    });
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      endedAt: '2026-12-15T09:02:00+01:00',
      matches: [FIXTURE_MATCH],
      rejected: [FIXTURE_DROP],
      checked: 40,
      otherTitles: 3,
    });
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T14:00:00+01:00',
      endedAt: '2026-12-15T14:03:00+01:00',
      checked: 12,
    });

    const { days } = await loadDayHeads(database.pool, OWNER_ID);

    expect(days.map(({ date }) => date)).toEqual(['2026-12-15', '2026-12-14']);
    expect(days[0]).toMatchObject({
      date: '2026-12-15',
      matches: [FIXTURE_MATCH],
      checked: 52,
      other_titles: 3,
      first_run: false,
    });
    expect(days[1]?.matches).toEqual([FIXTURE_MATCH]);
    expect((await loadDay(database.pool, OWNER_ID, '2026-12-15'))?.day?.rejected).toEqual([
      FIXTURE_DROP,
    ]);
  });

  it('leave out a run that failed and the runs of another person', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
    });
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T14:00:00+01:00',
      endedAt: '2026-12-15T14:00:30+01:00',
      outcome: 'failed',
      matches: [makeMatch({ company: 'Lost' })],
    });
    await database.pool.query('insert into users (id) values ($1) on conflict do nothing', [
      OTHER_USER_ID,
    ]);
    await insertRun(database.pool, {
      day: '2026-12-16',
      startedAt: '2026-12-16T09:00:00+01:00',
      endedAt: '2026-12-16T09:02:00+01:00',
      userId: OTHER_USER_ID,
    });

    const { days } = await loadDayHeads(database.pool, OWNER_ID);

    expect(days.map(({ date }) => date)).toEqual(['2026-12-15']);
    expect(days[0]?.matches).toEqual([FIXTURE_MATCH]);
    expect(await loadDay(database.pool, OWNER_ID, '2026-12-16')).toBeNull();
  });

  it('give the report the warnings and the boards that could not be read of its latest run', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      boards: [
        { name: 'Ashby', listings: 10, fresh: 1, notes: [] },
        { name: 'No Fluff Jobs', listings: 19, fresh: 1, notes: ['a page was unreadable'] },
      ],
      unread: [{ board: 'theprotocol.it', reason: 'HTTPError: 403' }],
    });

    const expected = {
      boards: [
        { name: 'No Fluff Jobs', listings: 19, fresh: 1, notes: ['a page was unreadable'] },
        { name: 'Ashby', listings: 10, fresh: 1, notes: [] },
      ],
      warnings: ['No Fluff Jobs: a page was unreadable'],
      unread: [{ board: 'theprotocol.it', reason: 'HTTPError: 403' }],
    };

    expect((await loadDayHeads(database.pool, OWNER_ID)).days[0]).toMatchObject(expected);
    expect((await loadDay(database.pool, OWNER_ID, '2026-12-15'))?.day).toMatchObject(expected);
  });

  it('read a day without the match that is not in the expected shape, and name what was left out', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-14',
      startedAt: '2026-12-14T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
    });
    const damaged = await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
    });
    await database.pool.query(
      'insert into matches (run_id, position, entry) values ($1, 0, $2::jsonb)',
      [damaged, '{"title": "a role without the rest"}'],
    );

    const { days, dayProblems } = await loadDayHeads(database.pool, OWNER_ID);

    expect(days.map(({ date }) => date)).toEqual(['2026-12-15', '2026-12-14']);
    expect(collectRoles(days)).toHaveLength(1);
    expect(dayProblems).toEqual([
      {
        date: '2026-12-15',
        problem: expect.stringContaining('partly in the expected shape: 1 listed role is left out'),
      },
    ]);
    expect(await loadDay(database.pool, OWNER_ID, '2026-12-15')).toEqual({
      date: '2026-12-15',
      day: expect.objectContaining({ matches: [] }),
      problem: expect.stringContaining('1 listed role is left out'),
    });
  });

  it('name a day whose boards are not in the expected shape, and keep the other days', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-14',
      startedAt: '2026-12-14T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
    });
    const damaged = await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
    });
    await database.pool.query(
      'insert into run_boards (run_id, name, listings, fresh, notes) values ($1, \'Ashby\', 1, 0, \'{"not": "a list"}\')',
      [damaged],
    );

    const { days, dayProblems } = await loadDayHeads(database.pool, OWNER_ID);

    expect(days.map(({ date }) => date)).toEqual(['2026-12-14']);
    expect(dayProblems).toEqual([
      { date: '2026-12-15', problem: expect.stringContaining('not in the expected shape (') },
    ]);
    expect((await loadDay(database.pool, OWNER_ID, '2026-12-15'))?.day).toBeNull();
  });

  it('leave a filtered-out role that is not in the expected shape to the page of its day', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
      rejected: [FIXTURE_DROP],
    });
    const damaged = await insertRun(database.pool, {
      day: '2026-12-16',
      startedAt: '2026-12-16T09:00:00+01:00',
    });
    await database.pool.query(
      'insert into rejections (run_id, position, entry) values ($1, 0, $2::jsonb)',
      [damaged, '{"title": "a role without the rest"}'],
    );

    const { days, dayProblems } = await loadDayHeads(database.pool, OWNER_ID);

    expect(days.map(({ date }) => date)).toEqual(['2026-12-16', '2026-12-15']);
    expect(dayProblems).toEqual([]);
    expect(await loadDay(database.pool, OWNER_ID, '2026-12-16')).toEqual({
      date: '2026-12-16',
      day: expect.objectContaining({ rejected: [] }),
      problem: expect.stringContaining('1 filtered-out role is left out'),
    });
    expect(await countRejectedByDayAndBoard(database.pool, OWNER_ID)).toEqual(
      new Map([['2026-12-15', new Map([['Ashby', 1]])]]),
    );
  });

  it('show a role dropped by the title rule on its day page and in the search, and not in the count of History', async () => {
    await emptyTables(database.pool);
    const byTitle: Rejected = {
      ...FIXTURE_DROP,
      title: 'Backend Developer',
      reason: 'no looked-for word in the title',
      stage: 'title',
    };
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
      rejected: [byTitle, FIXTURE_DROP],
    });

    expect((await loadDay(database.pool, OWNER_ID, '2026-12-15'))?.day?.rejected).toEqual([
      byTitle,
      FIXTURE_DROP,
    ]);
    expect(await countRejectedByDayAndBoard(database.pool, OWNER_ID)).toEqual(
      new Map([['2026-12-15', new Map([['Ashby', 1]])]]),
    );
    // The search of the dropped roles finds it, so that a word the role lacks can be seen and added.
    const found = await searchRejections(database.pool, OWNER_ID, 'backend');
    expect(found.rows.map(({ title }) => title)).toEqual(['Backend Developer']);
  });

  it('date each report from its latest run, in the local time of the day', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      endedAt: '2026-12-15T09:02:00+01:00',
    });
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T13:54:10+01:00',
      endedAt: '2026-12-15T13:56:02+01:00',
    });

    expect((await loadDayHeads(database.pool, OWNER_ID)).days[0]?.updated).toBe(
      clockTimeOf('2026-12-15T13:56:02+01:00'),
    );
  });

  it('find no day for an address that is not a date of the calendar', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, { day: '2026-12-15', startedAt: '2026-12-15T09:00:00+01:00' });

    for (const address of ['2026-02-30', '2026-12-15x', 'latest', '', '0000-01-01'])
      expect(await loadDay(database.pool, OWNER_ID, address)).toBeNull();
  });
});

describe('isCalendarDate', () => {
  it('accepts the days PostgreSQL can hold', () => {
    for (const text of ['2026-12-15', '2024-02-29', '0001-01-01', '9999-12-31'])
      expect(isCalendarDate(text)).toBe(true);
  });

  it('refuses a day that is not on the calendar or that PostgreSQL cannot hold', () => {
    for (const text of [
      '2026-02-30',
      '2026-12-15x',
      '',
      '0000-01-01',
      '0000-12-31',
      '-000001-01-01',
      '10000-01-01',
    ])
      expect(isCalendarDate(text)).toBe(false);
  });
});

describe('the history folded once for every run that ended well', () => {
  const seedOneDay = async (): Promise<void> => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-14',
      startedAt: '2026-12-14T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
      rejected: [FIXTURE_DROP],
    });
  };

  it('reads only the signature of the runs for a second request', async () => {
    await seedOneDay();
    const firstHeads = await loadDayHeads(database.pool, OWNER_ID);
    const firstCounts = await countRejectedByDayAndBoard(database.pool, OWNER_ID);
    const query = vi.spyOn(database.pool, 'query');

    expect(await loadDayHeads(database.pool, OWNER_ID)).toBe(firstHeads);
    expect(await countRejectedByDayAndBoard(database.pool, OWNER_ID)).toBe(firstCounts);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls.every(([sql]) => String(sql).includes('count(*)'))).toBe(true);
    query.mockRestore();
  });

  it('shows a new day on the next request after a run ended well', async () => {
    await seedOneDay();
    const before = await loadDayHeads(database.pool, OWNER_ID);
    const countsBefore = await countRejectedByDayAndBoard(database.pool, OWNER_ID);

    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      matches: [BOX_ROLE],
      rejected: [ONSITE_DROP],
    });

    const after = await loadDayHeads(database.pool, OWNER_ID);
    expect(after).not.toBe(before);
    expect(after.days.map(({ date }) => date)).toEqual(['2026-12-15', '2026-12-14']);
    const countsAfter = await countRejectedByDayAndBoard(database.pool, OWNER_ID);
    expect(countsAfter).not.toBe(countsBefore);
    expect([...countsAfter.keys()]).toContain('2026-12-15');
  });

  it('keeps the result when a run that did not end well appears', async () => {
    await seedOneDay();
    const before = await loadDayHeads(database.pool, OWNER_ID);

    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      outcome: 'failed',
    });

    expect(await loadDayHeads(database.pool, OWNER_ID)).toBe(before);
  });
});
