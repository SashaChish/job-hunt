import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAREER_PROBES_PER_RUN } from '@/core/constants/crawl';
import type { Rejected } from '@/core/schemas/daySchema';
import { makeMatch } from '@/test/dayFixture';
import { insertRun } from '@/test/storedRuns';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import {
  addCareerCompany,
  readCareerCompanies,
  readCareerPool,
  readFollowedCompanies,
  setCareerCompanyState,
  storeCareerPages,
} from './index';

const database = ownTestDatabase();

const NOW = new Date('2026-12-28T10:00:00Z');
const OTHER_USER = '11111111-2222-3333-4444-555555555555';

const MIGRATION = readFileSync(
  new URL('../../../../db/migrations/20261228120000_career_companies.sql', import.meta.url),
  'utf8',
);
const [MIGRATION_UP = '', MIGRATION_DOWN = ''] = MIGRATION.split('-- migrate:down');

const insertCompany = async (
  values: {
    board?: string;
    token: string;
    name?: string;
    state?: string;
    foundAt?: string;
    checkedAt?: string | null;
    goneAt?: string | null;
  },
  userId = OWNER_ID,
): Promise<void> => {
  await database.pool.query(
    'insert into career_companies (user_id, board, token, name, state, found_at, checked_at, gone_at) values ($1, $2, $3, $4, $5, $6, $7, $8)',
    [
      userId,
      values.board ?? 'greenhouse',
      values.token,
      values.name ?? values.token,
      values.state ?? 'proposed',
      values.foundAt ?? '2026-12-01T00:00:00Z',
      values.checkedAt ?? null,
      values.goneAt ?? null,
    ],
  );
};

const rejected = (company: string, source: string, stage: string): Rejected => ({
  source,
  title: 'Frontend Developer',
  company,
  contracts: [],
  reason: stage,
  url: null,
  stage,
});

const tokensOf = async (): Promise<string[]> =>
  (await readCareerCompanies(database.pool, OWNER_ID)).map(
    ({ board, token, state }) => `${board}/${token}:${state}`,
  );

describe('the companies of the career pages', () => {
  it('reads the companies of the owner only, in the order of their boards and names', async () => {
    await emptyTables(database.pool);
    await database.pool.query('insert into users (id) values ($1) on conflict do nothing', [
      OTHER_USER,
    ]);
    await insertCompany({ board: 'lever', token: 'swingdev', name: 'SwingDev', state: 'followed' });
    await insertCompany({ token: 'zeta', name: 'Zeta' });
    await insertCompany({ token: 'alpha', name: 'alpha', checkedAt: '2026-12-27T08:00:00Z' });
    await insertCompany({ token: 'other' }, OTHER_USER);

    const companies = await readCareerCompanies(database.pool, OWNER_ID);

    expect(companies.map(({ token }) => token)).toEqual(['alpha', 'zeta', 'swingdev']);
    expect(companies[0]).toEqual({
      board: 'greenhouse',
      token: 'alpha',
      name: 'alpha',
      state: 'proposed',
      foundVia: null,
      foundAt: '2026-12-01T00:00:00.000Z',
      checkedAt: '2026-12-27T08:00:00.000Z',
      openRoles: null,
      fittingRoles: null,
      goneAt: null,
    });
  });

  it('follows, hides and proposes again a company, and names one it does not know', async () => {
    await emptyTables(database.pool);
    await insertCompany({ token: 'gitlab' });

    const followed = await setCareerCompanyState(database.pool, OWNER_ID, {
      board: 'greenhouse',
      token: 'gitlab',
      state: 'followed',
    });
    expect(followed !== 'unknown' && followed.state).toBe('followed');
    await setCareerCompanyState(database.pool, OWNER_ID, {
      board: 'greenhouse',
      token: 'gitlab',
      state: 'hidden',
    });
    expect(await tokensOf()).toEqual(['greenhouse/gitlab:hidden']);

    expect(
      await setCareerCompanyState(database.pool, OWNER_ID, {
        board: 'lever',
        token: 'gitlab',
        state: 'followed',
      }),
    ).toBe('unknown');
  });

  it('adds a company by its token as followed, and follows one that was proposed already', async () => {
    await emptyTables(database.pool);
    await insertCompany({ token: 'docplanner', name: 'Docplanner sp. z o.o.', state: 'hidden' });

    const added = await addCareerCompany(
      database.pool,
      OWNER_ID,
      { board: 'ashby', token: 'linear', name: 'Linear' },
      NOW,
    );
    await addCareerCompany(
      database.pool,
      OWNER_ID,
      { board: 'greenhouse', token: 'docplanner', name: 'Docplanner' },
      NOW,
    );

    expect(added).toMatchObject({
      board: 'ashby',
      token: 'linear',
      state: 'followed',
      foundVia: null,
    });
    expect(await tokensOf()).toEqual(['ashby/linear:followed', 'greenhouse/docplanner:followed']);
    expect(
      (await readCareerCompanies(database.pool, OWNER_ID)).find(
        ({ token }) => token === 'docplanner',
      )?.name,
    ).toBe('Docplanner');
  });

  it('gives the companies followed of each career page, and none of another state', async () => {
    await emptyTables(database.pool);
    await insertCompany({ token: 'gitlab', name: 'GitLab', state: 'followed' });
    await insertCompany({ token: 'boxinc', name: 'Box', state: 'proposed' });
    await insertCompany({ board: 'lever', token: 'swingdev', name: 'SwingDev', state: 'followed' });

    expect(await readFollowedCompanies(database.pool, OWNER_ID)).toEqual({
      greenhouse: { gitlab: 'GitLab' },
      lever: { swingdev: 'SwingDev' },
      ashby: {},
    });
  });
});

describe('the pool a run refreshes', () => {
  it('offers the companies the other boards listed for the role, newest first, each once', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-20',
      startedAt: '2026-12-20T08:00:00Z',
      matches: [makeMatch({ company: 'Netguru', source: 'JustJoin.it' })],
      rejected: [
        rejected('Docplanner', 'No Fluff Jobs', 'level'),
        rejected('Title Only', 'Pracuj.pl', 'title'),
        rejected('GitLab', 'Greenhouse', 'level'),
      ],
    });
    await insertRun(database.pool, {
      day: '2026-12-27',
      startedAt: '2026-12-27T08:00:00Z',
      matches: [makeMatch({ company: 'NETGURU', source: 'Bulldogjob' })],
    });
    await insertRun(database.pool, {
      day: '2026-12-27',
      startedAt: '2026-12-27T09:00:00Z',
      outcome: 'failed',
      matches: [makeMatch({ company: 'Failed Run Co', source: 'Pracuj.pl' })],
    });
    await insertRun(database.pool, {
      day: '2026-09-01',
      startedAt: '2026-09-01T08:00:00Z',
      matches: [makeMatch({ company: 'Too Old', source: 'Pracuj.pl' })],
    });

    const { candidates } = await readCareerPool(database.pool, OWNER_ID, NOW);

    expect(candidates).toEqual([
      { company: 'NETGURU', seenOn: 'Bulldogjob' },
      { company: 'Docplanner', seenOn: 'No Fluff Jobs' },
    ]);
  });

  it('leaves out a company tried lately, and offers it again once the probe is old', async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-27',
      startedAt: '2026-12-27T08:00:00Z',
      matches: [
        makeMatch({ company: 'Netguru' }),
        makeMatch({ company: 'Docplanner', title: 'React Developer' }),
      ],
    });
    await database.pool.query(
      "insert into career_probes (user_id, company, probed_at) values ($1, 'netguru', '2026-12-20T00:00:00Z'), ($1, 'docplanner', '2026-08-01T00:00:00Z')",
      [OWNER_ID],
    );

    const { candidates } = await readCareerPool(database.pool, OWNER_ID, NOW);

    expect(candidates.map(({ company }) => company)).toEqual(['Docplanner']);
  });

  it(`offers at most ${CAREER_PROBES_PER_RUN} companies a run`, async () => {
    await emptyTables(database.pool);
    await insertRun(database.pool, {
      day: '2026-12-27',
      startedAt: '2026-12-27T08:00:00Z',
      matches: Array.from({ length: CAREER_PROBES_PER_RUN + 5 }, (_, index) =>
        makeMatch({ company: `Company ${index}` }),
      ),
    });

    const { candidates } = await readCareerPool(database.pool, OWNER_ID, NOW);

    expect(candidates).toHaveLength(CAREER_PROBES_PER_RUN);
  });

  it('rechecks the pages not checked for a week, never checked first, and never a hidden one', async () => {
    await emptyTables(database.pool);
    await insertCompany({ token: 'fresh', checkedAt: '2026-12-26T00:00:00Z' });
    await insertCompany({ token: 'stale', checkedAt: '2026-12-10T00:00:00Z' });
    await insertCompany({ token: 'never', state: 'followed' });
    await insertCompany({ token: 'hidden', state: 'hidden' });

    const { recheck } = await readCareerPool(database.pool, OWNER_ID, NOW);

    expect(recheck).toEqual([
      { board: 'greenhouse', token: 'never' },
      { board: 'greenhouse', token: 'stale' },
    ]);
  });

  it('stores what a run found and checked, and keeps the state the owner gave a page', async () => {
    await emptyTables(database.pool);
    await insertCompany({ token: 'hidden-one', state: 'hidden' });
    await insertCompany({ token: 'gitlab', state: 'followed' });
    await insertCompany({ token: 'acme', state: 'followed', goneAt: '2026-12-20T00:00:00Z' });

    await storeCareerPages(
      database.pool,
      OWNER_ID,
      {
        probed: ['Docplanner', 'docplanner', 'Hidden One'],
        found: [
          {
            board: 'greenhouse',
            token: 'docplanner',
            company: 'Docplanner',
            seenOn: 'JustJoin.it',
            openRoles: 8,
            fittingRoles: 3,
          },
          {
            board: 'greenhouse',
            token: 'hidden-one',
            company: 'Hidden One',
            seenOn: 'Pracuj.pl',
            openRoles: 1,
            fittingRoles: 0,
          },
        ],
        checked: [
          { board: 'greenhouse', token: 'gitlab', openRoles: 0, fittingRoles: 0, isGone: true },
          { board: 'greenhouse', token: 'acme', openRoles: 4, fittingRoles: 1, isGone: false },
        ],
      },
      NOW,
    );

    const companies = await readCareerCompanies(database.pool, OWNER_ID);
    const byToken = (token: string) => companies.find((company) => company.token === token);
    expect(byToken('docplanner')).toMatchObject({
      name: 'Docplanner',
      state: 'proposed',
      foundVia: 'JustJoin.it',
      checkedAt: NOW.toISOString(),
      openRoles: 8,
      fittingRoles: 3,
    });
    expect(byToken('hidden-one')).toMatchObject({ state: 'hidden', openRoles: 1 });
    expect(byToken('gitlab')).toMatchObject({ state: 'followed', goneAt: NOW.toISOString() });
    expect(byToken('acme')).toMatchObject({ goneAt: null, openRoles: 4, fittingRoles: 1 });
    const { rows } = await database.pool.query<{ company: string }>(
      'select company from career_probes where user_id = $1 order by company',
      [OWNER_ID],
    );
    expect(rows.map(({ company }) => company)).toEqual(['docplanner', 'hidden one']);
  });

  it('keeps when a page went first while it stays gone', async () => {
    await emptyTables(database.pool);
    await insertCompany({ token: 'acme', state: 'followed', goneAt: '2026-12-20T00:00:00Z' });

    await storeCareerPages(
      database.pool,
      OWNER_ID,
      {
        probed: [],
        found: [],
        checked: [
          { board: 'greenhouse', token: 'acme', openRoles: 0, fittingRoles: 0, isGone: true },
        ],
      },
      NOW,
    );

    expect((await readCareerCompanies(database.pool, OWNER_ID))[0]?.goneAt).toBe(
      '2026-12-20T00:00:00.000Z',
    );
  });
});

describe('the migration of the companies', () => {
  it('moves the companies of the settings rows to followed companies, and back', async () => {
    await emptyTables(database.pool);
    await insertCompany({ token: 'flix', name: 'Flix', state: 'followed' });
    await insertCompany({ token: 'boxinc', name: 'Box', state: 'proposed' });
    await insertCompany({ board: 'lever', token: 'swingdev', name: 'SwingDev', state: 'followed' });
    await database.pool.query(
      `insert into settings (user_id, key, value) values ($1, 'lever', '{"fallback_api_urls": ["https://example.invalid"]}'::jsonb)`,
      [OWNER_ID],
    );

    await database.pool.query(MIGRATION_DOWN);

    const { rows: before } = await database.pool.query<{ key: string; value: unknown }>(
      'select key, value from settings where user_id = $1 order by key',
      [OWNER_ID],
    );
    expect(before).toEqual([
      { key: 'ashby', value: { companies: {} } },
      { key: 'greenhouse', value: { companies: { flix: 'Flix' } } },
      {
        key: 'lever',
        value: {
          companies: { swingdev: 'SwingDev' },
          fallback_api_urls: ['https://example.invalid'],
        },
      },
    ]);

    await database.pool.query(MIGRATION_UP.replace('-- migrate:up', ''));

    expect(await tokensOf()).toEqual(['greenhouse/flix:followed', 'lever/swingdev:followed']);
    const { rows: after } = await database.pool.query<{ key: string; value: unknown }>(
      'select key, value from settings where user_id = $1 order by key',
      [OWNER_ID],
    );
    expect(after).toEqual([
      { key: 'lever', value: { fallback_api_urls: ['https://example.invalid'] } },
    ]);
  });
});
