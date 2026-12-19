import { describe, expect, it, vi } from 'vitest';
import { makeApplication } from '@/core/schemas/dayFixture';
import { readApplications, setApplication } from './applications';
import { emptyTables, ownTestDatabase } from './testDatabase';
import { OWNER_ID } from './users';

const database = ownTestDatabase();

const KEY = 'netguru|frontend react|senior';

describe('applications', () => {
  const readKey = async (): Promise<ReturnType<typeof makeApplication> | undefined> =>
    (await readApplications(database.pool, OWNER_ID)).applications[KEY];

  it('reads an empty set before any status was saved', async () => {
    await emptyTables(database.pool);

    expect(await readApplications(database.pool, OWNER_ID)).toEqual({
      applications: {},
      problem: null,
    });
  });

  it('saves a status and a note, and keeps other entries', async () => {
    await emptyTables(database.pool);
    await setApplication(database.pool, OWNER_ID, {
      key: 'other|role|senior',
      status: 'saved',
      note: 'kept',
    });

    const saved = await setApplication(database.pool, OWNER_ID, {
      key: KEY,
      status: 'applied',
      note: '  sent on Monday  ',
    });

    expect(saved).toEqual({
      status: 'applied',
      note: 'sent on Monday',
      since: expect.any(String),
      updated: expect.any(String),
    });
    expect((await readApplications(database.pool, OWNER_ID)).applications).toEqual({
      'other|role|senior': expect.objectContaining({ note: 'kept' }),
      [KEY]: expect.objectContaining({ status: 'applied', note: 'sent on Monday' }),
    });
  });

  it('dates the status from when it was set, not from a later note', async () => {
    await emptyTables(database.pool);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    try {
      await setApplication(database.pool, OWNER_ID, { key: KEY, status: 'applied', note: '' });
      vi.setSystemTime(new Date('2026-12-13T10:00:00Z'));

      await setApplication(database.pool, OWNER_ID, {
        key: KEY,
        status: null,
        note: 'call on Friday',
      });

      expect(await readKey()).toEqual({
        status: 'applied',
        note: 'call on Friday',
        since: '2026-12-10T10:00:00.000Z',
        updated: '2026-12-13T10:00:00.000Z',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('dates the status again when the status changes', async () => {
    await emptyTables(database.pool);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    try {
      await setApplication(database.pool, OWNER_ID, { key: KEY, status: 'applied', note: '' });
      vi.setSystemTime(new Date('2026-12-12T10:00:00Z'));

      const second = await setApplication(database.pool, OWNER_ID, {
        key: KEY,
        status: 'interview',
      });

      expect(second).toEqual({
        status: 'interview',
        note: '',
        since: '2026-12-12T10:00:00.000Z',
        updated: '2026-12-12T10:00:00.000Z',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no date on an old entry, and dates it from its last change when its note changes', async () => {
    await emptyTables(database.pool);
    await database.pool.query(
      'insert into applications (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, null, $5)',
      [OWNER_ID, KEY, 'applied', '', '2026-12-10T10:00:00Z'],
    );

    expect(await readKey()).toEqual({
      status: 'applied',
      note: '',
      since: undefined,
      updated: '2026-12-10T10:00:00.000Z',
    });

    const dated = await setApplication(database.pool, OWNER_ID, {
      key: KEY,
      status: null,
      note: 'new note',
    });

    expect(dated).toMatchObject({ since: '2026-12-10T10:00:00.000Z', note: 'new note' });
  });

  it('removes the entry when the status is cleared and the note is empty', async () => {
    await emptyTables(database.pool);
    await setApplication(database.pool, OWNER_ID, { key: KEY, status: 'applied', note: '' });

    expect(
      await setApplication(database.pool, OWNER_ID, { key: KEY, status: null, note: '' }),
    ).toBeNull();
    expect((await readApplications(database.pool, OWNER_ID)).applications).toEqual({});
  });

  it('lets two changes to one role that arrive together both land', async () => {
    await emptyTables(database.pool);
    await setApplication(database.pool, OWNER_ID, { key: KEY, status: 'saved', note: '' });

    await Promise.all([
      setApplication(database.pool, OWNER_ID, { key: KEY, status: 'applied' }),
      setApplication(database.pool, OWNER_ID, { key: KEY, status: null, note: 'call on Friday' }),
    ]);

    expect(await readKey()).toMatchObject({ status: 'applied', note: 'call on Friday' });
  });

  it('keeps the statuses of another person apart', async () => {
    await emptyTables(database.pool);
    const other = '11111111-2222-3333-4444-555555555555';
    await database.pool.query('insert into users (id) values ($1)', [other]);
    await setApplication(database.pool, other, { key: KEY, status: 'applied', note: '' });

    expect((await readApplications(database.pool, OWNER_ID)).applications).toEqual({});
    expect((await readApplications(database.pool, other)).applications[KEY]).toMatchObject({
      status: 'applied',
    });
  });

  it('reports statuses that are not in the expected shape and shows none of them', async () => {
    await emptyTables(database.pool);
    await database.pool.query(
      'insert into applications (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, null, $5)',
      [OWNER_ID, KEY, 'forgotten', '', '2026-12-10T10:00:00Z'],
    );

    const { applications, problem } = await readApplications(database.pool, OWNER_ID);

    expect(applications).toEqual({});
    expect(problem).toContain('The statuses are not in the expected shape');
  });
});
