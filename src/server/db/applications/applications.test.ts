import { describe, expect, it, vi } from 'vitest';
import { roleKey } from '@/core/domain/roleKey';
import { matchSchema, type Identity } from '@/core/schemas/daySchema';
import type { Application } from '@/core/schemas/applicationSchema';
import { makeMatch } from '@/test/dayFixture';
import { readApplications, roleExists, setApplication } from './index';
import { insertRun } from '@/test/storedRuns';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';

const database = ownTestDatabase();

const KEY = 'netguru|frontend react|senior';

describe('applications', () => {
  const readKey = async (): Promise<Application | undefined> =>
    (await readApplications(database.pool, OWNER_ID)).applications[KEY];

  it('reads an empty set before any status was saved', async () => {
    await emptyTables(database.pool);

    expect(await readApplications(database.pool, OWNER_ID)).toEqual({
      applications: {},
      unreadableKeys: [],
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

      await setApplication(database.pool, OWNER_ID, { key: KEY, note: 'call on Friday' });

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

    const dated = await setApplication(database.pool, OWNER_ID, { key: KEY, note: 'new note' });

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

  it('keeps the note of a role whose status is cleared, without a status or a date', async () => {
    await emptyTables(database.pool);
    await setApplication(database.pool, OWNER_ID, {
      key: KEY,
      status: 'applied',
      note: 'call on Friday',
    });

    const cleared = await setApplication(database.pool, OWNER_ID, { key: KEY, status: null });

    expect(cleared).toEqual({ status: null, note: 'call on Friday', updated: expect.any(String) });
    expect(await readKey()).toMatchObject({
      status: null,
      note: 'call on Friday',
      since: undefined,
    });
  });

  it('keeps a note typed on a role without a status, and sets no status', async () => {
    await emptyTables(database.pool);

    expect(await setApplication(database.pool, OWNER_ID, { key: KEY, note: 'ask Anna' })).toEqual({
      status: null,
      note: 'ask Anna',
      updated: expect.any(String),
    });

    const withStatus = await setApplication(database.pool, OWNER_ID, { key: KEY, status: 'saved' });
    expect(withStatus).toMatchObject({
      status: 'saved',
      note: 'ask Anna',
      since: expect.any(String),
    });
    expect(await setApplication(database.pool, OWNER_ID, { key: KEY, note: '' })).toMatchObject({
      status: 'saved',
      note: '',
    });
  });

  it('lets two changes to one role that arrive together both land', async () => {
    await emptyTables(database.pool);
    await setApplication(database.pool, OWNER_ID, { key: KEY, status: 'saved', note: '' });

    await Promise.all([
      setApplication(database.pool, OWNER_ID, { key: KEY, status: 'applied' }),
      setApplication(database.pool, OWNER_ID, { key: KEY, note: 'call on Friday' }),
    ]);

    expect(await readKey()).toMatchObject({ status: 'applied', note: 'call on Friday' });
  });

  it('lets the first two changes of a role, before it has a row, both land', async () => {
    await emptyTables(database.pool);

    await Promise.all([
      setApplication(database.pool, OWNER_ID, { key: KEY, status: 'applied' }),
      setApplication(database.pool, OWNER_ID, { key: KEY, note: 'call on Friday' }),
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

  it('leaves out a status that is not in the expected shape, names its key, and keeps the others', async () => {
    await emptyTables(database.pool);
    await setApplication(database.pool, OWNER_ID, { key: 'other|role|senior', status: 'saved' });
    await database.pool.query(
      'insert into applications (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, null, $5)',
      [OWNER_ID, KEY, 'forgotten', '', '2026-12-10T10:00:00Z'],
    );

    const { applications, unreadableKeys, problem } = await readApplications(
      database.pool,
      OWNER_ID,
    );

    expect(Object.keys(applications)).toEqual(['other|role|senior']);
    expect(unreadableKeys).toEqual([KEY]);
    expect(problem).toContain('1 status is not in the expected shape');
  });
});

/** Identities with the cases a key must keep: title words out of alphabetical order, no level, no title word, letters beyond ASCII. */
const IDENTITIES: Identity[] = [
  makeMatch().identity,
  { company: 'box', tokens: ['react', 'frontend', 'engineer'], levels: [] },
  { company: 'stx next', tokens: [], levels: ['senior', 'lead'] },
  { company: 'łódź software', tokens: ['frontend'], levels: ['mid'] },
  { company: '', tokens: [], levels: [] },
];

describe('the key of a listed role', () => {
  it('is stored with each match, the same as roleKey() gives', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      matches: IDENTITIES.map((identity) => makeMatch({ identity })),
    });

    const { rows } = await database.pool.query<{ entry: unknown; role_key: string }>(
      'select entry, role_key from matches order by position',
    );

    expect(rows).toHaveLength(IDENTITIES.length);
    for (const { entry, role_key } of rows)
      expect(role_key).toBe(roleKey(matchSchema.parse(entry).identity));
  });

  it('is null for a match without an identity, which is still stored', async () => {
    await emptyTables(database.pool);
    const runId = await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
    });
    await database.pool.query(
      'insert into matches (run_id, position, entry) values ($1, 0, $2::jsonb)',
      [runId, '{"title": "a role without the rest"}'],
    );

    const { rows } = await database.pool.query('select role_key from matches');

    expect(rows).toEqual([{ role_key: null }]);
  });

  it('is known when a run of the person that ended well listed the role', async () => {
    await emptyTables(database.pool);
    const other = '11111111-2222-3333-4444-555555555555';
    await database.pool.query('insert into users (id) values ($1) on conflict do nothing', [other]);
    const listed = makeMatch();
    const lost = makeMatch({ identity: { company: 'lost', tokens: ['frontend'], levels: [] } });
    const elsewhere = makeMatch({ identity: { company: 'elsewhere', tokens: [], levels: [] } });
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      matches: [listed],
    });
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T14:00:00+01:00',
      outcome: 'failed',
      matches: [lost],
    });
    await insertRun(database.pool, {
      day: '2026-12-15',
      startedAt: '2026-12-15T09:00:00+01:00',
      userId: other,
      matches: [elsewhere],
    });

    const isKnown = (match: typeof listed) =>
      roleExists(database.pool, OWNER_ID, roleKey(match.identity));

    expect(await isKnown(listed)).toBe(true);
    expect(await isKnown(lost)).toBe(false);
    expect(await isKnown(elsewhere)).toBe(false);
    expect(await roleExists(database.pool, OWNER_ID, 'nobody|frontend|')).toBe(false);
  });
});
