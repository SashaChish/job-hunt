import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rolePresetOf } from '@/core/constants/rolePresets';
import { roleValuesOf } from '@/core/domain/rolePresets';
import { BOARDS, ruleSectionOf } from '@/core/schemas/boards';
import { RULE_SECTIONS, type RuleSection, type SectionValues } from '@/core/schemas/ruleSections';
import type { RolePresetRef } from '@/core/schemas/rolePresets';
import { makeScriptConfig } from '@/test/dayFixture';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { startCrawl } from '@/server/db/crawls';
import { openRun } from '@/server/db/runs';
import {
  readRolePresets,
  readRules,
  removeOwnRole,
  ROLE_PRESETS_KEY,
  valueAt,
  withValueAt,
  writeRuleSection,
  type SectionSnapshot,
} from './index';

const database = ownTestDatabase();

const section = (id: string): RuleSection => {
  const found = ruleSectionOf(id);
  if (!found) throw new Error(`There is no section ${id}.`);
  return found;
};

const saveSection = async (id: string, values: SectionValues) => {
  const { sections } = await readRules(database.pool, OWNER_ID);
  const expected = sections.find(({ id: sectionId }) => sectionId === id)?.values ?? {};
  return writeRuleSection(database.pool, OWNER_ID, section(id), values, expected);
};

const sectionOf = async (id: string, userId = OWNER_ID): Promise<SectionSnapshot | undefined> =>
  (await readRules(database.pool, userId)).sections.find(({ id: sectionId }) => sectionId === id);

const storeConfig = async (config: Record<string, unknown>, userId = OWNER_ID): Promise<void> => {
  for (const [key, value] of Object.entries(config)) {
    if (value === undefined) continue;
    await database.pool.query(
      'insert into settings (user_id, key, value) values ($1, $2, $3::jsonb) on conflict (user_id, key) do update set value = excluded.value',
      [userId, key, JSON.stringify(value)],
    );
  }
};

const storedRules = async (userId = OWNER_ID): Promise<Record<string, unknown>> => {
  const { rows } = await database.pool.query<{ key: string; value: unknown }>(
    'select key, value from settings where user_id = $1',
    [userId],
  );
  return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
};

const MIGRATION = readFileSync(
  new URL('../../../../db/migrations/20261222010000_search_rules.sql', import.meta.url),
  'utf8',
);
const CONVERSION_UP = (MIGRATION.split('-- migrate:down')[0] ?? '').replace('-- migrate:up', '');

const CATEGORIES_MIGRATION = readFileSync(
  new URL('../../../../db/migrations/20261225235900_solidjobs_categories.sql', import.meta.url),
  'utf8',
);
const [CATEGORIES_UP = '', CATEGORIES_DOWN = ''] = CATEGORIES_MIGRATION.split('-- migrate:down');
const upOf = (sql: string): string => sql.replace('-- migrate:up', '');

const BOARD_SEARCH_MIGRATION = readFileSync(
  new URL('../../../../db/migrations/20261227195522_board_search_from_role.sql', import.meta.url),
  'utf8',
);
const BOARD_SEARCH_UP = upOf(BOARD_SEARCH_MIGRATION.split('-- migrate:down')[0] ?? '');

const RULES_BEFORE = {
  nofluffjobs: {
    search_url: 'https://nofluffjobs.com/pl',
    max_result_pages: 5,
    categories: ['frontend'],
  },
  justjoin: { categories: ['javascript'], lookback_days: 10 },
  onlyfrontendjobs: { feed_url: 'https://www.onlyfrontendjobs.com/feed.xml' },
  solidjobs: { categories: ['Developer'], page_size: 500 },
  bulldogjob: { levels: ['senior', 'lead', 'Middle'], max_pages: 12 },
  pracuj: { keywords: ['senior frontend', 'react developer'] },
  theprotocol: { keywords: ['frontend'] },
  luxoft: { keywords: ['React'] },
  career_pages: {
    greenhouse: { companies: { flix: 'Flix', capco: 'Capco' } },
    lever: { companies: { swingdev: 'SwingDev' } },
    ashby: { companies: { clickup: 'ClickUp' } },
  },
  eligible_location_words: [
    'poland',
    'polska',
    'europe',
    'european',
    'worldwide',
    'global',
    'anywhere',
    'emea',
  ],
  hybrid_cities: ['Kraków', 'Krakow'],
  max_posting_age_days: 10,
  seniorities: ['Senior', 'Lead', 'Expert', 'Middle'],
  accepted_languages: ['en', 'uk', 'ua', 'ru'],
  salary_min_monthly: 14000,
  mid_level_without_salary: true,
  required_years_min: 1,
  required_years_max: 6,
  required_title_words_any: ['frontend', 'front-end', 'react'],
  excluded_title_words: ['intern', 'angular'],
  core_title_words: ['react', 'next'],
  core_stack: ['React', 'Next.js'],
  stacks_not_on_cv: ['Angular', 'Vue', 'Python'],
  cv_skills: ['HTML', 'CSS', 'React'],
  ignored_musts: ['communication skills'],
  skill_aliases: { 'react.js': 'react' },
  min_listings_expected: { 'No Fluff Jobs': 10 },
  reject_ads_in_polish: true,
  disabled_boards: [],
};

describe('the search rules', () => {
  it('starts a section of which nothing is stored blank, and reads a board that has no row', async () => {
    await emptyTables(database.pool);

    const { sections } = await readRules(database.pool, OWNER_ID);

    expect(sections.map(({ id }) => id)).toEqual([
      'boards',
      ...BOARDS.map(({ key }) => key),
      ...RULE_SECTIONS.map(({ id }) => id),
    ]);
    expect(sections.every(({ problem }) => problem === null)).toBe(true);
    expect(sections.find(({ id }) => id === 'location')).toEqual({
      id: 'location',
      values: {
        'location.remote_regions': [],
        'location.remote_words': [],
        'location.hybrid_cities': [],
        'location.onsite_cities': [],
      },
      problem: null,
      startsBlank: true,
    });
    expect(sections.find(({ id }) => id === 'pay')).toEqual({
      id: 'pay',
      values: { 'pay.min_monthly': null, 'pay.keep_without_pay': false },
      problem: null,
      startsBlank: true,
    });
    expect(sections.find(({ id }) => id === 'boards')).toEqual({
      id: 'boards',
      values: { disabled_boards: [] },
      problem: null,
      startsBlank: false,
    });
    expect(sections.find(({ id }) => id === 'lever')).toEqual({
      id: 'lever',
      values: { 'lever.companies': {} },
      problem: null,
      startsBlank: true,
    });
    expect(sections.find(({ id }) => id === 'bulldogjob')).toEqual({
      id: 'bulldogjob',
      values: {},
      problem: null,
      startsBlank: false,
    });
  });

  it('names the key of a section that is stored only in part', async () => {
    await emptyTables(database.pool);
    await database.pool.query(
      "insert into settings (user_id, key, value) values ($1, 'pay', '{\"keep_without_pay\": true}'::jsonb)",
      [OWNER_ID],
    );

    expect(await sectionOf('pay')).toEqual({
      id: 'pay',
      values: {},
      problem: 'pay.min_monthly: Enter a whole number.',
      startsBlank: false,
    });
  });

  it('reads every section of stored rules without a problem', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());

    const { sections } = await readRules(database.pool, OWNER_ID);

    expect(sections.map(({ problem }) => problem)).toEqual(sections.map(() => null));
    expect(sections.find(({ id }) => id === 'pay')?.values).toEqual({
      'pay.min_monthly': 14000,
      'pay.keep_without_pay': true,
    });
    expect(sections.find(({ id }) => id === 'nofluffjobs')).toEqual({
      id: 'nofluffjobs',
      values: {},
      problem: null,
      startsBlank: false,
    });
    expect(sections.find(({ id }) => id === 'greenhouse')?.values).toEqual({
      'greenhouse.companies': { boxinc: 'Box' },
    });
  });

  it('reads a board without a problem from a row that still holds the search of before', async () => {
    await emptyTables(database.pool);
    await storeConfig(
      makeScriptConfig({
        pracuj: { keywords: ['react'] },
        justjoin: { categories: ['javascript'] },
      }),
    );

    const { sections } = await readRules(database.pool, OWNER_ID);

    expect(sections.every(({ problem }) => problem === null)).toBe(true);
    expect(sections.find(({ id }) => id === 'pracuj')?.values).toEqual({});
  });

  it('names the key of a section that is not in the expected shape and keeps the others readable', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig({ pay: { min_monthly: 'lots', keep_without_pay: true } }));

    const { sections } = await readRules(database.pool, OWNER_ID);

    expect(sections.find(({ id }) => id === 'pay')).toEqual({
      id: 'pay',
      values: {},
      problem: 'pay.min_monthly: Enter a whole number.',
      startsBlank: false,
    });
    expect(sections.filter(({ id }) => id !== 'pay').every(({ problem }) => problem === null)).toBe(
      true,
    );
  });

  it('shows what the owner set, and not a constant of the script that the row of a board happens to hold', async () => {
    await emptyTables(database.pool);
    await storeConfig(
      makeScriptConfig({
        lever: {
          companies: { swingdev: 'SwingDev' },
          fallback_api_urls: ['https://example.invalid'],
        },
      }),
    );

    expect(await sectionOf('lever')).toEqual({
      id: 'lever',
      values: { 'lever.companies': { swingdev: 'SwingDev' } },
      problem: null,
      startsBlank: false,
    });
  });

  it('writes the fields it is given and carries every other key through unchanged', async () => {
    await emptyTables(database.pool);
    const config = makeScriptConfig({
      lever: {
        companies: { swingdev: 'SwingDev' },
        fallback_api_urls: ['https://example.invalid'],
      },
    });
    await storeConfig(config);

    await saveSection('lever', {
      'lever.companies': { swingdev: 'SwingDev', logz: 'Logz.io' },
    });
    await saveSection('greenhouse', { 'greenhouse.companies': { flix: 'Flix' } });

    const stored = await storedRules();
    expect(valueAt(stored, ['lever', 'companies'])).toEqual({
      swingdev: 'SwingDev',
      logz: 'Logz.io',
    });
    expect(valueAt(stored, ['lever', 'fallback_api_urls'])).toEqual(['https://example.invalid']);
    expect(valueAt(stored, ['greenhouse'])).toEqual({ companies: { flix: 'Flix' } });
    expect(valueAt(stored, ['ashby'])).toEqual(config.ashby);
    expect(valueAt(stored, ['role'])).toEqual(config.role);
  });

  it('refuses a save made over a section that another tab changed, and keeps that change', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const loaded = (await sectionOf('pay'))?.values ?? {};

    expect(
      await writeRuleSection(
        database.pool,
        OWNER_ID,
        section('pay'),
        { ...loaded, 'pay.min_monthly': 15000 },
        loaded,
      ),
    ).toBe('saved');
    expect(
      await writeRuleSection(
        database.pool,
        OWNER_ID,
        section('pay'),
        { ...loaded, 'pay.min_monthly': 16000 },
        loaded,
      ),
    ).toBe('changed elsewhere');

    expect((await sectionOf('pay'))?.values['pay.min_monthly']).toBe(15000);
  });

  it('saves again over what the same page saved last', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const loaded = (await sectionOf('boards'))?.values ?? {};
    const first = { disabled_boards: ['Luxoft'] };

    expect(await writeRuleSection(database.pool, OWNER_ID, section('boards'), first, loaded)).toBe(
      'saved',
    );
    expect(
      await writeRuleSection(
        database.pool,
        OWNER_ID,
        section('boards'),
        { disabled_boards: ['Luxoft', 'Lever'] },
        first,
      ),
    ).toBe('saved');
    expect(
      await writeRuleSection(
        database.pool,
        OWNER_ID,
        section('boards'),
        { disabled_boards: [] },
        loaded,
      ),
    ).toBe('changed elsewhere');
  });

  it('saves a section that started blank over its blank values', async () => {
    await emptyTables(database.pool);
    const blank = (await sectionOf('location'))?.values ?? {};

    expect(
      await writeRuleSection(
        database.pool,
        OWNER_ID,
        section('location'),
        { ...blank, 'location.hybrid_cities': ['Kraków'] },
        blank,
      ),
    ).toBe('saved');
    expect((await sectionOf('location'))?.startsBlank).toBe(false);
  });

  it('writes every field of a section when the values hold all of them', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());

    await saveSection('pay', {
      'pay.min_monthly': 15000,
      'pay.keep_without_pay': false,
    });

    expect(await sectionOf('pay')).toEqual({
      id: 'pay',
      values: { 'pay.min_monthly': 15000, 'pay.keep_without_pay': false },
      problem: null,
      startsBlank: false,
    });
  });

  it('writes a key that has no row yet', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());

    await saveSection('boards', {
      disabled_boards: ['Luxoft'],
    });

    expect((await storedRules()).disabled_boards).toEqual(['Luxoft']);
  });

  it('writes a board block that is missing', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig({ lever: undefined }));

    await saveSection('lever', { 'lever.companies': { swingdev: 'SwingDev' } });

    const stored = await storedRules();
    expect(valueAt(stored, ['lever'])).toEqual({ companies: { swingdev: 'SwingDev' } });
    expect(valueAt(stored, ['greenhouse'])).toEqual(makeScriptConfig().greenhouse);
  });

  it('leaves the rules of another person alone', async () => {
    await emptyTables(database.pool);
    const other = '11111111-2222-3333-4444-555555555555';
    await database.pool.query('insert into users (id) values ($1)', [other]);
    await saveSection('pay', {
      'pay.min_monthly': 15000,
      'pay.keep_without_pay': false,
    });

    const { rows } = await database.pool.query('select user_id from settings where user_id = $1', [
      other,
    ]);

    expect(rows).toEqual([]);
  });

  it('stores when the rules last changed, on the clock of the database', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const before = (await storedRules())['rules_changed_at'];
    expect(before).toBeUndefined();

    await saveSection('level', {
      'level.accepted': ['mid', 'senior'],
      'level.max_years_asked': 6,
    });
    const { rows } = await database.pool.query<{ value: unknown; is_recent: boolean }>(
      "select value, (value #>> '{}')::timestamptz > now() - interval '1 minute' as is_recent from settings where user_id = $1 and key = 'rules_changed_at'",
      [OWNER_ID],
    );

    expect(typeof rows[0]?.value).toBe('string');
    expect(rows[0]?.is_recent).toBe(true);
    // The time of the change is not a rule: the page does not read it as one.
    expect(
      (await readRules(database.pool, OWNER_ID)).sections.every(({ problem }) => problem === null),
    ).toBe(true);
  });

  it('notes no change of the rules for the same values, a board or the switch of the boards', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const stored = await storedRules();

    await saveSection('pay', {
      'pay.min_monthly': valueAt(stored, ['pay', 'min_monthly']),
      'pay.keep_without_pay': valueAt(stored, ['pay', 'keep_without_pay']),
    });
    await saveSection('greenhouse', {
      'greenhouse.companies': { boxinc: 'Box', flix: 'Flix' },
    });
    await saveSection('boards', {
      disabled_boards: ['Pracuj.pl'],
    });

    expect((await storedRules())['rules_changed_at']).toBeUndefined();
    expect(valueAt(await storedRules(), ['greenhouse', 'companies'])).toEqual({
      boxinc: 'Box',
      flix: 'Flix',
    });
  });

  it('converts the rules a run read before into the sections of today', async () => {
    await emptyTables(database.pool);
    await storeConfig(RULES_BEFORE);
    await database.pool.query(
      "insert into postings (user_id, posting_id, verdict, reason) values ($1, 'nfj:1', 'dismissed', 'level is Mid')",
      [OWNER_ID],
    );

    await database.pool.query(CONVERSION_UP);
    await database.pool.query(upOf(CATEGORIES_UP));
    await database.pool.query(BOARD_SEARCH_UP);

    const { sections } = await readRules(database.pool, OWNER_ID);
    expect(sections.map(({ problem }) => problem)).toEqual(sections.map(() => null));
    const valuesOf = async (id: string): Promise<Record<string, unknown>> =>
      (await sectionOf(id))?.values ?? {};
    // The levels and the languages the owner typed in the words of the boards are the ladder and the codes now.
    expect(await valuesOf('level')).toEqual({
      'level.accepted': ['senior', 'lead', 'expert', 'mid'],
      'level.max_years_asked': 6,
    });
    expect(await valuesOf('languages')).toEqual({ 'languages.spoken': ['en', 'uk', 'ru'] });
    expect(await valuesOf('location')).toEqual({
      'location.remote_regions': ['poland', 'europe', 'worldwide'],
      'location.remote_words': [],
      'location.hybrid_cities': ['Kraków'],
      'location.onsite_cities': [],
    });
    // Two entries spelled the same are one to the search: the page keeps the first.
    expect(await valuesOf('role')).toEqual({
      'role.titles_any': ['frontend', 'react'],
      'role.titles_none': ['intern', 'angular'],
      'role.skills_core': ['React', 'Next.js'],
      'role.skills_other': ['Angular', 'Vue', 'Python'],
    });
    expect(await valuesOf('pay')).toEqual({
      'pay.min_monthly': 14000,
      'pay.keep_without_pay': true,
    });
    expect(await valuesOf('freshness')).toEqual({ 'freshness.max_days': 10 });
    expect(await valuesOf('companies')).toEqual({ 'companies.excluded': [] });
    expect(await valuesOf('greenhouse')).toEqual({
      'greenhouse.companies': { flix: 'Flix', capco: 'Capco' },
    });
    expect(await valuesOf('lever')).toEqual({ 'lever.companies': { swingdev: 'SwingDev' } });
    const stored = await storedRules();
    // The keys that are constants of the script now, the dead ones and the search of the boards are gone.
    expect(Object.keys(stored).sort()).toEqual([
      'ashby',
      'companies',
      'cv',
      'disabled_boards',
      'freshness',
      'greenhouse',
      'languages',
      'level',
      'lever',
      'location',
      'pay',
      'role',
      'rules_changed_at',
    ]);
    // The conversion changed the rules: the next run judges again what was dropped before it.
    const now = new Date('2026-12-22T10:00:00Z');
    const lease = '0123456789abcdef0123456789abcdef';
    const opened = await openRun(
      database.pool,
      OWNER_ID,
      { day: '2026-12-22', lease },
      { now, processStartedAt: () => null },
    );
    if (opened.kind !== 'opened') throw new Error('The run did not open.');
    const started = await startCrawl(
      database.pool,
      OWNER_ID,
      { runId: opened.runId, lease, pid: 4242, day: '2026-12-22' },
      now,
    );
    expect(started.kind === 'started' && started.crawl.memory.rejudged).toEqual(['nfj:1']);
    expect(started.kind === 'started' && started.crawl.memory.dismissed).toEqual([]);
  });
});

describe('the categories of solid.jobs', () => {
  it('turns the one category a row held into a list of one, and back, leaving the rest of the row', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig({ solidjobs: { category: 'Tester', page_size: 500 } }));

    await database.pool.query(upOf(CATEGORIES_UP));

    expect(valueAt(await storedRules(), ['solidjobs'])).toEqual({
      categories: ['Tester'],
      page_size: 500,
    });
    // The page no longer edits what a run asks SolidJobs for: it comes from the Role section.
    expect((await sectionOf('solidjobs'))?.values).toEqual({});

    await database.pool.query(CATEGORIES_DOWN);

    expect(valueAt(await storedRules(), ['solidjobs'])).toEqual({
      category: 'Tester',
      page_size: 500,
    });
  });

  it('leaves a row that holds a list already alone', async () => {
    await emptyTables(database.pool);
    const solidjobs = { categories: ['Tester'], page_size: 500 };
    await storeConfig(makeScriptConfig({ solidjobs }));

    await database.pool.query(upOf(CATEGORIES_UP));

    expect(valueAt(await storedRules(), ['solidjobs'])).toEqual(solidjobs);
  });
});

describe('the search of the boards that comes from the Role section', () => {
  it('drops the categories and the keywords of the six boards, a row left empty with them, and nothing else', async () => {
    await emptyTables(database.pool);
    await storeConfig({
      nofluffjobs: { categories: ['frontend'], max_result_pages: 5 },
      justjoin: { categories: ['javascript'] },
      solidjobs: { categories: ['Developer'] },
      pracuj: { keywords: ['senior frontend'] },
      theprotocol: { keywords: ['frontend'] },
      luxoft: { keywords: ['React'], max_pages: 3 },
      lever: { companies: { swingdev: 'SwingDev' } },
      role: { titles_any: ['frontend'] },
    });

    await database.pool.query(BOARD_SEARCH_UP);

    expect(await storedRules()).toEqual({
      nofluffjobs: { max_result_pages: 5 },
      luxoft: { max_pages: 3 },
      lever: { companies: { swingdev: 'SwingDev' } },
      role: { titles_any: ['frontend'] },
    });
  });
});

describe('the role presets', () => {
  const OWN_ID = '9f3c1a2e-8b4d-4e6f-9a1b-2c3d4e5f6071';
  const SECOND_OWN_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
  const NOTHING_STORED = { families: {}, own: [] };

  const roleListsOf = (titles: string[]): SectionValues => ({
    'role.titles_any': titles,
    'role.titles_none': ['intern'],
    'role.skills_core': ['React'],
    'role.skills_other': ['Angular'],
  });
  const ownRoleOf = (id: string, label: string): RolePresetRef => ({ id, label });

  /** Saves the Role section over the values it reads now, as the page does. */
  const saveRole = async (values: SectionValues, preset?: RolePresetRef) =>
    writeRuleSection(
      database.pool,
      OWNER_ID,
      section('role'),
      values,
      (await sectionOf('role'))?.values ?? {},
      preset,
    );

  it('reads nothing stored as nothing changed, and keeps no row until a role is saved', async () => {
    await emptyTables(database.pool);

    expect(await readRolePresets(database.pool, OWNER_ID)).toEqual({
      presets: NOTHING_STORED,
      problem: null,
    });

    await storeConfig(makeScriptConfig());
    await saveSection('role', roleListsOf(['gardener']));

    expect((await storedRules())[ROLE_PRESETS_KEY]).toBeUndefined();
  });

  it('stores the lists a family is saved with, and drops them when it is saved as it came', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const frontend = rolePresetOf('frontend-react');
    if (frontend === undefined) throw new Error('There is no frontend-react family.');
    const changed = roleListsOf(['frontend', 'solidity']);

    expect(await saveRole(changed, { id: 'frontend-react' })).toEqual({
      saved: { families: { 'frontend-react': changed }, own: [] },
    });
    expect(valueAt(await storedRules(), ['role'])).toEqual({
      titles_any: ['frontend', 'solidity'],
      titles_none: ['intern'],
      skills_core: ['React'],
      skills_other: ['Angular'],
    });

    expect(await saveRole(roleValuesOf(frontend), { id: 'frontend-react' })).toEqual({
      saved: NOTHING_STORED,
    });
    expect(valueAt(await storedRules(), [ROLE_PRESETS_KEY])).toEqual(NOTHING_STORED);
  });

  it('adds a role of the owner with its first save, and renames it with the next', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const lists = roleListsOf(['banking']);

    expect(await saveRole(lists, ownRoleOf(OWN_ID, 'React at a bank'))).toEqual({
      saved: { families: {}, own: [{ id: OWN_ID, label: 'React at a bank', values: lists }] },
    });

    const longer = roleListsOf(['banking', 'fintech']);
    expect(await saveRole(longer, ownRoleOf(OWN_ID, 'Banking and fintech'))).toEqual({
      saved: {
        families: {},
        own: [{ id: OWN_ID, label: 'Banking and fintech', values: longer }],
      },
    });
    expect((await sectionOf('role'))?.values).toEqual(longer);
  });

  it('refuses a name another role of the owner has, and writes nothing then', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    await saveRole(roleListsOf(['banking']), ownRoleOf(OWN_ID, 'React at a bank'));
    const before = await storedRules();

    expect(
      await saveRole(roleListsOf(['insurance']), ownRoleOf(SECOND_OWN_ID, 'React at a bank')),
    ).toEqual({ refusal: 'Another role of yours has this name.' });

    expect(await storedRules()).toEqual(before);
  });

  it('notes no change of the rules when a role is saved with the lists the run reads already', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const asStored = (await sectionOf('role'))?.values ?? {};

    expect(await saveRole(asStored, ownRoleOf(OWN_ID, 'Same lists'))).toEqual({
      saved: { families: {}, own: [{ id: OWN_ID, label: 'Same lists', values: asStored }] },
    });

    expect((await storedRules())['rules_changed_at']).toBeUndefined();
    expect(valueAt(await storedRules(), ['role'])).toEqual(makeScriptConfig().role);
  });

  it('removes a role of the owner and refuses a family, and a run keeps the lists it reads', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const lists = roleListsOf(['banking']);
    await saveRole(lists, ownRoleOf(OWN_ID, 'React at a bank'));

    expect(await removeOwnRole(database.pool, OWNER_ID, 'frontend-react')).toBe(
      'not a role of the owner',
    );
    expect(await removeOwnRole(database.pool, OWNER_ID, OWN_ID)).toEqual({
      presets: NOTHING_STORED,
    });

    expect((await sectionOf('role'))?.values).toEqual(lists);
  });

  it('refuses a save made over a role that another tab changed, and stores nothing under it', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());
    const loaded = (await sectionOf('role'))?.values ?? {};
    await saveRole(roleListsOf(['devops']), { id: 'devops' });

    // This tab still expects the role it loaded, before the other tab saved DevOps over it.
    expect(
      await writeRuleSection(
        database.pool,
        OWNER_ID,
        section('role'),
        roleListsOf(['qa']),
        loaded,
        { id: 'qa' },
      ),
    ).toBe('changed elsewhere');

    expect(valueAt(await storedRules(), [ROLE_PRESETS_KEY])).toEqual({
      families: { devops: roleListsOf(['devops']) },
      own: [],
    });
  });

  it('names the problem of a row that is not in the expected shape', async () => {
    await emptyTables(database.pool);
    await storeConfig({
      [ROLE_PRESETS_KEY]: { families: { 'frontend-react': { titles_any: ['x'] } }, own: [] },
    });

    expect(await readRolePresets(database.pool, OWNER_ID)).toEqual({
      presets: NOTHING_STORED,
      problem: 'families.frontend-react.role.titles_any: This setting has not been set.',
    });
  });
});

describe('value paths', () => {
  it('reads a value at a path and returns undefined where there is none', () => {
    const object = { a: { b: 'x', y: 2 } };
    expect(valueAt(object, ['a', 'b'])).toBe('x');
    expect(valueAt(object, ['a'])).toEqual({ b: 'x', y: 2 });
    expect(valueAt(object, ['a', 'c'])).toBeUndefined();
    expect(valueAt(object, ['a', 'c', 'd'])).toBeUndefined();
    expect(valueAt(null, ['a'])).toBeUndefined();
    expect(valueAt(object, [])).toBe(object);
    expect(valueAt({ a: ['x'] }, ['a', '0'])).toBeUndefined();
  });

  it('sets a value at a path without moving the other keys or changing the original', () => {
    const object = { a: { x: 1, y: 2 }, b: 3 };
    expect(withValueAt(object, ['a', 'y'], 9)).toEqual({ a: { x: 1, y: 9 }, b: 3 });
    expect(withValueAt(object, ['a', 'z'], 5)).toEqual({ a: { x: 1, y: 2, z: 5 }, b: 3 });
    expect(withValueAt(object, ['c'], 4)).toEqual({ a: { x: 1, y: 2 }, b: 3, c: 4 });
    expect(withValueAt(object, [], 7)).toBe(7);
    expect(object).toEqual({ a: { x: 1, y: 2 }, b: 3 });
  });

  it('replaces a parent that is not an object', () => {
    expect(withValueAt({ a: 'text' }, ['a', 'b'], 1)).toEqual({ a: { b: 1 } });
    expect(withValueAt(['x'], ['a'], 1)).toEqual({ a: 1 });
  });
});
