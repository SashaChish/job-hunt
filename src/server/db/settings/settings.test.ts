import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOARDS, ruleSectionOf } from '@/core/schemas/boards';
import { RULE_SECTIONS, type RuleSection, type SectionValues } from '@/core/schemas/ruleSections';
import { makeScriptConfig } from '@/test/dayFixture';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { startCrawl } from '@/server/db/crawls';
import { openRun } from '@/server/db/runs';
import { readRules, valueAt, withValueAt, writeRuleSection, type SectionSnapshot } from './index';

const database = ownTestDatabase();

const section = (id: string): RuleSection => {
  const found = ruleSectionOf(id);
  if (!found) throw new Error(`There is no section ${id}.`);
  return found;
};

/** Saves a section over what is stored now, as a page that has just been loaded does. */
const saveSection = async (id: string, values: SectionValues) => {
  const { sections } = await readRules(database.pool, OWNER_ID);
  const expected = sections.find(({ id: sectionId }) => sectionId === id)?.values ?? {};
  return writeRuleSection(database.pool, OWNER_ID, section(id), values, expected);
};

const sectionOf = async (id: string, userId = OWNER_ID): Promise<SectionSnapshot | undefined> =>
  (await readRules(database.pool, userId)).sections.find(({ id: sectionId }) => sectionId === id);

/** Stores the rules as rows of the settings table: one row per top-level key. */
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

/** The rules as a run read them before they stopped naming one role: the values of the owner, cut to what matters. */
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
    expect(sections.find(({ id }) => id === 'nofluffjobs')).toEqual({
      id: 'nofluffjobs',
      values: { 'nofluffjobs.categories': [] },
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
    expect(sections.find(({ id }) => id === 'nofluffjobs')?.values).toEqual({
      'nofluffjobs.categories': ['frontend'],
    });
    expect(sections.find(({ id }) => id === 'solidjobs')?.values).toEqual({
      'solidjobs.categories': ['Developer'],
    });
    expect(sections.find(({ id }) => id === 'greenhouse')?.values).toEqual({
      'greenhouse.companies': { boxinc: 'Box' },
    });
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
      makeScriptConfig({ nofluffjobs: { categories: ['frontend'], max_result_pages: 5 } }),
    );

    expect(await sectionOf('nofluffjobs')).toEqual({
      id: 'nofluffjobs',
      values: { 'nofluffjobs.categories': ['frontend'] },
      problem: null,
      startsBlank: false,
    });
  });

  it('writes the fields it is given and carries every other key through unchanged', async () => {
    await emptyTables(database.pool);
    const config = makeScriptConfig({
      nofluffjobs: { categories: ['frontend'], max_result_pages: 5 },
    });
    await storeConfig(config);

    await saveSection('nofluffjobs', {
      'nofluffjobs.categories': ['frontend', 'backend'],
    });
    await saveSection('justjoin', {
      'justjoin.categories': ['javascript', 'testing'],
    });

    const stored = await storedRules();
    expect(valueAt(stored, ['nofluffjobs', 'categories'])).toEqual(['frontend', 'backend']);
    expect(valueAt(stored, ['justjoin', 'categories'])).toEqual(['javascript', 'testing']);
    expect(valueAt(stored, ['nofluffjobs', 'max_result_pages'])).toBe(5);
    expect(valueAt(stored, ['solidjobs'])).toEqual(config.solidjobs);
    expect(valueAt(stored, ['luxoft'])).toEqual(config.luxoft);
    expect(valueAt(stored, ['greenhouse'])).toEqual(config.greenhouse);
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
    await storeConfig(makeScriptConfig({ luxoft: undefined }));

    await saveSection('luxoft', {
      'luxoft.keywords': ['React'],
    });

    const stored = await storedRules();
    expect(valueAt(stored, ['luxoft'])).toEqual({ keywords: ['React'] });
    expect(valueAt(stored, ['nofluffjobs'])).toEqual(makeScriptConfig().nofluffjobs);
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
    const nofluffjobs = BOARDS.find(({ key }) => key === 'nofluffjobs');
    if (nofluffjobs === undefined) throw new Error('No Fluff Jobs is a board.');

    await saveSection('pay', {
      'pay.min_monthly': valueAt(stored, ['pay', 'min_monthly']),
      'pay.keep_without_pay': valueAt(stored, ['pay', 'keep_without_pay']),
    });
    await saveSection('nofluffjobs', {
      'nofluffjobs.categories': ['backend'],
    });
    await saveSection('boards', {
      disabled_boards: ['Pracuj.pl'],
    });

    expect((await storedRules())['rules_changed_at']).toBeUndefined();
    expect(valueAt(await storedRules(), ['nofluffjobs', 'categories'])).toEqual(['backend']);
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
    // The keys that are constants of the script now, and the dead ones, are gone.
    expect(Object.keys(stored).sort()).toEqual([
      'ashby',
      'companies',
      'cv',
      'disabled_boards',
      'freshness',
      'greenhouse',
      'justjoin',
      'languages',
      'level',
      'lever',
      'location',
      'luxoft',
      'nofluffjobs',
      'pay',
      'pracuj',
      'role',
      'rules_changed_at',
      'solidjobs',
      'theprotocol',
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
    expect((await sectionOf('solidjobs'))?.values).toEqual({
      'solidjobs.categories': ['Tester'],
    });

    await database.pool.query(CATEGORIES_DOWN);

    expect(valueAt(await storedRules(), ['solidjobs'])).toEqual({
      category: 'Tester',
      page_size: 500,
    });
  });

  it('leaves a row that holds a list already alone', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());

    await database.pool.query(upOf(CATEGORIES_UP));

    expect(valueAt(await storedRules(), ['solidjobs'])).toEqual(makeScriptConfig().solidjobs);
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
