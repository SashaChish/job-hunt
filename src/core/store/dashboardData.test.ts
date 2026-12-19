import { describe, expect, it } from 'vitest';
import { makeApplication, makeMatch } from '@/core/schemas/dayFixture';
import { loadDashboardData } from './dashboardData';
import { emptyTables, ownTestDatabase } from './testDatabase';
import { OWNER_ID } from './users';

const database = ownTestDatabase();

const insertMatchOf = async (day: string, company: string): Promise<void> => {
  const { rows } = await database.pool.query<{ id: number }>(
    "insert into runs (user_id, day, started_at, ended_at, outcome, detail) values ($1, $2::date, $3, $3, 'ok', '') returning id::int as id",
    [OWNER_ID, day, `${day}T09:00:00+01:00`],
  );
  await database.pool.query(
    'insert into matches (run_id, position, entry) values ($1, 0, $2::jsonb)',
    [
      rows[0].id,
      JSON.stringify(
        makeMatch({
          company,
          identity: { company: company.toLowerCase(), tokens: ['frontend'], levels: ['senior'] },
        }),
      ),
    ],
  );
};

describe('loadDashboardData', () => {
  it('gives the days, every role once, the statuses and no problem', async () => {
    await emptyTables(database.pool);
    await insertMatchOf('2026-12-15', 'Netguru');
    await insertMatchOf('2026-12-16', 'STX Next');
    await database.pool.query(
      'insert into applications (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, $5, $5)',
      [OWNER_ID, 'stx next|frontend|senior', 'applied', '', '2026-12-16T10:00:00Z'],
    );

    const data = await loadDashboardData(database.pool, OWNER_ID);

    expect(data.days.map(({ date }) => date)).toEqual(['2026-12-16', '2026-12-15']);
    expect(data.roles.map(({ key }) => key)).toEqual([
      'stx next|frontend|senior',
      'netguru|frontend|senior',
    ]);
    expect(data.applications).toEqual({
      'stx next|frontend|senior': makeApplication({
        note: '',
        since: '2026-12-16T10:00:00.000Z',
        updated: '2026-12-16T10:00:00.000Z',
      }),
    });
    expect(data.applicationsProblem).toBeNull();
    expect(data.unreadableDays).toEqual([]);
  });

  it('names a day whose stored report is not in the expected shape', async () => {
    await emptyTables(database.pool);
    await insertMatchOf('2026-12-15', 'Netguru');
    const { rows } = await database.pool.query<{ id: number }>(
      "insert into runs (user_id, day, started_at, ended_at, outcome, detail) values ($1, $2::date, $3, $3, 'ok', '') returning id::int as id",
      [OWNER_ID, '2026-12-16', '2026-12-16T09:00:00+01:00'],
    );
    await database.pool.query(
      'insert into rejections (run_id, position, entry) values ($1, 0, $2::jsonb)',
      [rows[0].id, '{"title": "a role without the rest"}'],
    );

    const { days, roles, unreadableDays } = await loadDashboardData(database.pool, OWNER_ID);

    expect(days).toHaveLength(1);
    expect(roles).toHaveLength(1);
    expect(unreadableDays).toEqual([
      { date: '2026-12-16', problem: expect.stringContaining('not in the expected shape') },
    ]);
  });
});
