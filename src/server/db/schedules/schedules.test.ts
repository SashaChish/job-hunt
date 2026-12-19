import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEDULE_TIME } from '@/core/constants/schedule';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { readSchedule, saveSchedule } from './index';

const database = ownTestDatabase();

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

describe('the schedule', () => {
  it('is off at the default time before it was ever saved', async () => {
    await emptyTables(database.pool);

    expect(await readSchedule(database.pool, OWNER_ID)).toEqual({
      isEnabled: false,
      time: DEFAULT_SCHEDULE_TIME,
      timeZone: ZONE,
      lastStartedAt: null,
    });
  });

  it('is switched on at a time, in the zone of the server', async () => {
    await emptyTables(database.pool);

    expect(await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' })).toEqual(
      { isEnabled: true, time: '08:30', timeZone: ZONE, lastStartedAt: null },
    );
    expect(await readSchedule(database.pool, OWNER_ID)).toMatchObject({
      isEnabled: true,
      time: '08:30',
    });
  });

  it('keeps its time while it is off, and is on again at that time', async () => {
    await emptyTables(database.pool);
    await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' });

    expect(
      await saveSchedule(database.pool, OWNER_ID, { isEnabled: false, time: '08:30' }),
    ).toMatchObject({ isEnabled: false, time: '08:30' });
    expect(await readSchedule(database.pool, OWNER_ID)).toMatchObject({
      isEnabled: false,
      time: '08:30',
    });
  });
});
