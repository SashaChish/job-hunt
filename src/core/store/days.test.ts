import { describe, expect, it } from 'vitest';
import { makeDay, makeMatch } from '@/core/schemas/dayFixture';
import type { Board, Match, Rejected } from '@/core/schemas/daySchema';
import { loadDays } from './days';
import { emptyTables, ownTestDatabase } from './testDatabase';
import { OWNER_ID } from './users';

const database = ownTestDatabase();

const OTHER_USER_ID = '11111111-2222-3333-4444-555555555555';

interface StoredRun {
  day: string;
  startedAt: string;
  endedAt?: string | null;
  outcome?: string;
  checked?: number;
  otherTitles?: number;
  boards?: Board[];
  unread?: { board: string; reason: string }[];
  matches?: Match[];
  rejected?: Rejected[];
}

/** Writes one run and what it reported, the way the report of a crawl is stored. */
const insertRun = async ({
  day,
  startedAt,
  endedAt = null,
  outcome = 'ok',
  checked = 0,
  otherTitles = 0,
  boards = [],
  unread = [],
  matches = [],
  rejected = [],
}: StoredRun): Promise<number> => {
  const { rows } = await database.pool.query<{ id: number }>(
    'insert into runs (user_id, day, started_at, ended_at, outcome, detail, checked, other_titles) values ($1, $2::date, $3, $4, $5, $6, $7, $8) returning id::int as id',
    [OWNER_ID, day, startedAt, endedAt, outcome, '', checked, otherTitles],
  );
  const id = rows[0].id;
  for (const [position, entry] of matches.entries()) {
    await database.pool.query(
      'insert into matches (run_id, position, entry) values ($1, $2, $3::jsonb)',
      [id, position, JSON.stringify(entry)],
    );
  }
  for (const [position, entry] of rejected.entries()) {
    await database.pool.query(
      'insert into rejections (run_id, position, entry) values ($1, $2, $3::jsonb)',
      [id, position, JSON.stringify(entry)],
    );
  }
  for (const board of boards) {
    await database.pool.query(
      'insert into run_boards (run_id, name, listings, fresh, notes) values ($1, $2, $3, $4, $5::jsonb)',
      [id, board.name, board.listings, board.fresh, JSON.stringify(board.notes)],
    );
  }
  for (const { board, reason } of unread) {
    await database.pool.query(
      'insert into run_unread (run_id, board, reason) values ($1, $2, $3)',
      [id, board, reason],
    );
  }
  return id;
};

const fixture = makeDay();
const FIXTURE_MATCH = fixture.matches[0];
const FIXTURE_DROP = fixture.rejected[0];
if (FIXTURE_MATCH === undefined || FIXTURE_DROP === undefined)
  throw new Error('The fixture holds a match and a filtered-out role.');

describe('loadDays', () => {
  it('finds nothing before the first run', async () => {
    await emptyTables(database.pool);

    expect(await loadDays(database.pool, OWNER_ID)).toEqual([]);
  });

  it('folds every day from its runs, newest first', async () => {
    await emptyTables(database.pool);
    await insertRun({
      day: '2026-12-14',
      startedAt: '2026-12-14T09:00:00+01:00',
      endedAt: '2026-12-14T09:02:00+01:00',
      matches: [FIXTURE_MATCH],
      checked: 30,
    });
    await insertRun({
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      endedAt: '2026-12-15T09:02:00+01:00',
      matches: [FIXTURE_MATCH],
      rejected: [FIXTURE_DROP],
      checked: 40,
      otherTitles: 3,
    });
    await insertRun({
      day: '2026-12-15',
      startedAt: '2026-12-15T14:00:00+01:00',
      endedAt: '2026-12-15T14:03:00+01:00',
      checked: 12,
    });

    const tracked = await loadDays(database.pool, OWNER_ID);

    expect(tracked.map(({ date, problem }) => [date, problem])).toEqual([
      ['2026-12-15', null],
      ['2026-12-14', null],
    ]);
    expect(tracked[0]?.day).toMatchObject({
      date: '2026-12-15',
      matches: [FIXTURE_MATCH],
      rejected: [FIXTURE_DROP],
      checked: 52,
      other_titles: 3,
      first_run: false,
    });
    expect(tracked[1]?.day?.matches).toEqual([FIXTURE_MATCH]);
  });

  it('leaves out a run that failed and the runs of another person', async () => {
    await emptyTables(database.pool);
    await insertRun({
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
    });
    await insertRun({
      day: '2026-12-15',
      startedAt: '2026-12-15T14:00:00+01:00',
      endedAt: '2026-12-15T14:00:30+01:00',
      outcome: 'failed',
      matches: [makeMatch({ company: 'Lost' })],
    });
    await database.pool.query('insert into users (id) values ($1)', [OTHER_USER_ID]);
    await database.pool.query(
      'insert into runs (user_id, day, started_at, ended_at, outcome, detail) values ($1, $2::date, $3, $4, $5, $6)',
      [
        OTHER_USER_ID,
        '2026-12-16',
        '2026-12-16T09:00:00+01:00',
        '2026-12-16T09:02:00+01:00',
        'ok',
        '',
      ],
    );

    const tracked = await loadDays(database.pool, OWNER_ID);

    expect(tracked.map(({ date }) => date)).toEqual(['2026-12-15']);
    expect(tracked[0]?.day?.matches).toEqual([FIXTURE_MATCH]);
  });

  it('gives the report the warnings and the boards that could not be read of its latest run', async () => {
    await emptyTables(database.pool);
    await insertRun({
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      boards: [
        { name: 'Ashby', listings: 10, fresh: 1, notes: [] },
        { name: 'No Fluff Jobs', listings: 19, fresh: 1, notes: ['a page was unreadable'] },
      ],
      unread: [{ board: 'theprotocol.it', reason: 'HTTPError: 403' }],
    });

    const day = (await loadDays(database.pool, OWNER_ID))[0]?.day;

    expect(day).toMatchObject({
      boards: [
        { name: 'No Fluff Jobs', listings: 19, fresh: 1, notes: ['a page was unreadable'] },
        { name: 'Ashby', listings: 10, fresh: 1, notes: [] },
      ],
      warnings: ['No Fluff Jobs: a page was unreadable'],
      unread: ['theprotocol.it: HTTPError: 403'],
    });
  });

  it('reports a day whose report is not in the expected shape, and keeps the other days', async () => {
    await emptyTables(database.pool);
    await insertRun({
      day: '2026-12-14',
      startedAt: '2026-12-14T09:00:00+01:00',
      matches: [FIXTURE_MATCH],
    });
    const damaged = await insertRun({ day: '2026-12-15', startedAt: '2026-12-15T09:00:00+01:00' });
    await database.pool.query(
      'insert into matches (run_id, position, entry) values ($1, 0, $2::jsonb)',
      [damaged, '{"title": "a role without the rest"}'],
    );

    const tracked = await loadDays(database.pool, OWNER_ID);

    expect(tracked[0]?.day).toBeNull();
    expect(tracked[0]?.problem).toContain('not in the expected shape');
    expect(tracked[1]?.day?.matches).toEqual([FIXTURE_MATCH]);
  });

  it('dates each report from its latest run, in the local time of the day', async () => {
    await emptyTables(database.pool);
    const lastEnd = new Date('2026-12-15T13:56:02+01:00');
    await insertRun({
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      endedAt: '2026-12-15T09:02:00+01:00',
    });
    await insertRun({
      day: '2026-12-15',
      startedAt: '2026-12-15T13:54:10+01:00',
      endedAt: lastEnd.toISOString(),
    });

    const clockTime = `${String(lastEnd.getHours()).padStart(2, '0')}:${String(lastEnd.getMinutes()).padStart(2, '0')}`;

    expect((await loadDays(database.pool, OWNER_ID))[0]?.day?.updated).toBe(clockTime);
  });
});
