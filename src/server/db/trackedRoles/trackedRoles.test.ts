import { describe, expect, it } from 'vitest';
import { roleKey } from '@/core/domain/roleKey';
import { makeMatch } from '@/test/dayFixture';
import { insertRun } from '@/test/storedRuns';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { setRoleStatus } from '@/server/db/roleStatuses';
import { OWNER_ID } from '@/server/db/users';
import { loadTrackedRoles } from './index';

const database = ownTestDatabase();

const READABLE = makeMatch();
const UNREADABLE = makeMatch({
  title: 'Frontend Engineer',
  identity: { company: 'box', tokens: ['frontend', 'engineer'], levels: [] },
});

const insertDay = (day: string, matches = [READABLE, UNREADABLE]) =>
  insertRun(database.pool, {
    day,
    startedAt: `${day}T09:00:00+01:00`,
    endedAt: `${day}T09:02:00+01:00`,
    matches,
  });

describe('loadTrackedRoles', () => {
  it('reads the days newest first with their roles, and no notice when all is in order', async () => {
    await emptyTables(database.pool);
    await insertDay('2026-12-14', [READABLE]);
    await insertDay('2026-12-15');
    await setRoleStatus(database.pool, OWNER_ID, {
      key: roleKey(READABLE.identity),
      status: 'applied',
    });

    const tracked = await loadTrackedRoles(database.pool, OWNER_ID);

    expect(tracked.days.map(({ date }) => date)).toEqual(['2026-12-15', '2026-12-14']);
    expect(tracked.roles.map(({ key }) => key).toSorted()).toEqual(
      [roleKey(READABLE.identity), roleKey(UNREADABLE.identity)].toSorted(),
    );
    expect(tracked.roleStatuses[roleKey(READABLE.identity)]).toMatchObject({ status: 'applied' });
    expect(tracked.notices).toEqual([]);
  });

  it('leaves out a role whose status cannot be read, and says so', async () => {
    await emptyTables(database.pool);
    await insertDay('2026-12-15');
    await database.pool.query(
      'insert into role_statuses (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, null, $5)',
      [OWNER_ID, roleKey(UNREADABLE.identity), 'forgotten', '', '2026-12-10T10:00:00Z'],
    );

    const tracked = await loadTrackedRoles(database.pool, OWNER_ID);

    expect(tracked.roles.map(({ key }) => key)).toEqual([roleKey(READABLE.identity)]);
    expect(tracked.notices).toHaveLength(1);
    expect(tracked.notices[0]).toContain('left out of every list');
  });
});
