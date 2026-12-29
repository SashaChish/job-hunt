import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEDULE_TIME } from '@/core/constants/schedule';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { claimScheduledDay, readSchedule, saveSchedule } from './index';

const database = ownTestDatabase();

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const MORNING = new Date('2026-12-19T07:00:00Z');
const NOON = new Date('2026-12-19T11:00:00Z');

describe('the schedule', () => {
  it('is off at the default time before it was ever saved', async () => {
    await emptyTables(database.pool);

    expect(await readSchedule(database.pool, OWNER_ID)).toEqual({
      isEnabled: false,
      time: DEFAULT_SCHEDULE_TIME,
      timeZone: ZONE,
      lastStartedAt: null,
      changedAt: null,
    });
  });

  it('is switched on at a time, in the zone of the server', async () => {
    await emptyTables(database.pool);

    expect(
      await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' }, MORNING),
    ).toEqual({
      isEnabled: true,
      time: '08:30',
      timeZone: ZONE,
      lastStartedAt: null,
      changedAt: MORNING,
    });
    expect(await readSchedule(database.pool, OWNER_ID)).toMatchObject({
      isEnabled: true,
      time: '08:30',
    });
  });

  it('notes the moment it was switched or moved, and keeps it on a save that changes nothing', async () => {
    await emptyTables(database.pool);
    await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' }, MORNING);

    expect(
      (await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' }, NOON))
        .changedAt,
    ).toEqual(MORNING);
    expect(
      (await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '09:15' }, NOON))
        .changedAt,
    ).toEqual(NOON);
  });

  it('keeps its time while it is off, and is on again at that time', async () => {
    await emptyTables(database.pool);
    await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' }, MORNING);

    expect(
      await saveSchedule(database.pool, OWNER_ID, { isEnabled: false, time: '08:30' }, NOON),
    ).toMatchObject({ isEnabled: false, time: '08:30' });
    expect(await readSchedule(database.pool, OWNER_ID)).toMatchObject({
      isEnabled: false,
      time: '08:30',
    });
  });
});

describe('claimScheduledDay', () => {
  const DUE = new Date('2026-12-19T07:30:00Z');

  it('claims a day once', async () => {
    await emptyTables(database.pool);
    await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' }, MORNING);

    expect(await claimScheduledDay(database.pool, OWNER_ID, DUE, NOON, null)).toBe(true);
    expect(await claimScheduledDay(database.pool, OWNER_ID, DUE, NOON, null)).toBe(false);
    expect((await readSchedule(database.pool, OWNER_ID)).lastStartedAt).toEqual(NOON);
  });

  it('claims a day again when a run was cut by sleep after the day was claimed, and once more only', async () => {
    await emptyTables(database.pool);
    await saveSchedule(database.pool, OWNER_ID, { isEnabled: true, time: '08:30' }, MORNING);
    const cut = new Date('2026-12-19T13:00:00Z');
    const again = new Date('2026-12-19T13:05:00Z');

    expect(await claimScheduledDay(database.pool, OWNER_ID, DUE, NOON, cut)).toBe(true);
    expect(await claimScheduledDay(database.pool, OWNER_ID, DUE, again, cut)).toBe(true);
    expect(await claimScheduledDay(database.pool, OWNER_ID, DUE, NOON, cut)).toBe(false);
    expect((await readSchedule(database.pool, OWNER_ID)).lastStartedAt).toEqual(again);
  });

  it('claims nothing while the schedule is off', async () => {
    await emptyTables(database.pool);
    await saveSchedule(database.pool, OWNER_ID, { isEnabled: false, time: '08:30' }, MORNING);

    expect(await claimScheduledDay(database.pool, OWNER_ID, DUE, NOON, null)).toBe(false);
  });
});
