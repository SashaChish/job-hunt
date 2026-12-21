import { describe, expect, it } from 'vitest';
import { BOARDS, ruleSectionOf } from '@/core/schemas/boards';
import { RULE_SECTIONS, type RuleSection } from '@/core/schemas/ruleSections';
import { makeScriptConfig } from '@/test/dayFixture';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { readRules, valueAt, withValueAt, writeRuleSection, type SectionSnapshot } from './index';

const database = ownTestDatabase();

const section = (id: string): RuleSection => {
  const found = ruleSectionOf(id);
  if (!found) throw new Error(`There is no section ${id}.`);
  return found;
};

const sectionOf = async (id: string): Promise<SectionSnapshot | undefined> =>
  (await readRules(database.pool, OWNER_ID)).sections.find(({ id: sectionId }) => sectionId === id);

/** Stores the rules as rows of the settings table: one row per top-level key. */
const storeConfig = async (config: Record<string, unknown>): Promise<void> => {
  for (const [key, value] of Object.entries(config)) {
    if (value === undefined) continue;
    await database.pool.query(
      'insert into settings (user_id, key, value) values ($1, $2, $3::jsonb) on conflict (user_id, key) do update set value = excluded.value',
      [OWNER_ID, key, JSON.stringify(value)],
    );
  }
};

const storedRules = async (): Promise<Record<string, unknown>> => {
  const { rows } = await database.pool.query<{ key: string; value: unknown }>(
    'select key, value from settings where user_id = $1',
    [OWNER_ID],
  );
  return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
};

describe('the search rules', () => {
  it('names the keys that were never set, and shows the defaults of those that have one', async () => {
    await emptyTables(database.pool);

    const { sections } = await readRules(database.pool, OWNER_ID);

    expect(sections.map(({ id }) => id)).toEqual([
      'boards',
      ...BOARDS.map(({ key }) => key),
      ...RULE_SECTIONS.map(({ id }) => id),
    ]);
    expect(sections.find(({ id }) => id === 'location')).toEqual({
      id: 'location',
      values: {},
      problem: 'eligible_location_words: This setting has not been set.',
    });
    expect(sections.find(({ id }) => id === 'boards')).toEqual({
      id: 'boards',
      values: { disabled_boards: [] },
      problem: null,
    });
    expect(sections.find(({ id }) => id === 'nofluffjobs')).toEqual({
      id: 'nofluffjobs',
      values: {},
      problem: 'nofluffjobs.categories: This setting has not been set.',
    });
    expect(sections.find(({ id }) => id === 'onlyfrontendjobs')).toEqual({
      id: 'onlyfrontendjobs',
      values: {},
      problem: null,
    });
  });

  it('reads every section of stored rules without a problem', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());

    const { sections } = await readRules(database.pool, OWNER_ID);

    expect(sections.map(({ problem }) => problem)).toEqual(sections.map(() => null));
    expect(sections.find(({ id }) => id === 'salary')?.values).toEqual({
      salary_min_monthly: 14000,
      mid_level_without_salary: true,
    });
    expect(sections.find(({ id }) => id === 'nofluffjobs')?.values).toEqual({
      'nofluffjobs.categories': ['frontend'],
    });
    expect(sections.find(({ id }) => id === 'solidjobs')?.values).toEqual({
      'solidjobs.category': 'Developer',
    });
  });

  it('names the key of a section that is not in the expected shape and keeps the others readable', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig({ salary_min_monthly: 'lots' }));

    const { sections } = await readRules(database.pool, OWNER_ID);

    expect(sections.find(({ id }) => id === 'salary')).toEqual({
      id: 'salary',
      values: {},
      problem: 'salary_min_monthly: Enter a whole number.',
    });
    expect(
      sections.filter(({ id }) => id !== 'salary').every(({ problem }) => problem === null),
    ).toBe(true);
  });

  it('shows the fallback of the script for keys that were never set', async () => {
    await emptyTables(database.pool);
    await storeConfig(
      makeScriptConfig({ other_language_title_stems: undefined, reject_ads_in_polish: undefined }),
    );

    expect((await sectionOf('language'))?.problem).toBeNull();
    expect((await sectionOf('language'))?.values).toMatchObject({
      other_language_title_stems: [],
      reject_ads_in_polish: false,
    });
  });

  it('writes the fields it is given and carries every other key through unchanged', async () => {
    await emptyTables(database.pool);
    const config = makeScriptConfig();
    await storeConfig(config);

    await writeRuleSection(database.pool, OWNER_ID, section('nofluffjobs'), {
      'nofluffjobs.categories': ['frontend', 'react'],
    });
    await writeRuleSection(database.pool, OWNER_ID, section('justjoin'), {
      'justjoin.categories': ['javascript', 'typescript'],
    });

    const stored = await storedRules();
    expect(valueAt(stored, ['nofluffjobs', 'categories'])).toEqual(['frontend', 'react']);
    expect(valueAt(stored, ['justjoin', 'categories'])).toEqual(['javascript', 'typescript']);
    expect(valueAt(stored, ['nofluffjobs', 'search_url'])).toBe(
      valueAt(config, ['nofluffjobs', 'search_url']),
    );
    expect(valueAt(stored, ['nofluffjobs', 'max_result_pages'])).toBe(5);
    expect(valueAt(stored, ['justjoin', 'lookback_days'])).toBe(10);
    expect(valueAt(stored, ['solidjobs'])).toEqual(config.solidjobs);
    expect(valueAt(stored, ['luxoft'])).toEqual(config.luxoft);
    expect(valueAt(stored, ['career_pages'])).toEqual(config.career_pages);
  });

  it('writes every field of a section when the values hold all of them', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());

    await writeRuleSection(database.pool, OWNER_ID, section('salary'), {
      salary_min_monthly: 15000,
      mid_level_without_salary: false,
    });

    expect(await sectionOf('salary')).toEqual({
      id: 'salary',
      values: { salary_min_monthly: 15000, mid_level_without_salary: false },
      problem: null,
    });
  });

  it('writes a key that has no row yet', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig());

    await writeRuleSection(database.pool, OWNER_ID, section('boards'), {
      disabled_boards: ['Luxoft'],
    });

    expect((await storedRules()).disabled_boards).toEqual(['Luxoft']);
  });

  it('writes a board block that is missing', async () => {
    await emptyTables(database.pool);
    await storeConfig(makeScriptConfig({ luxoft: undefined }));

    await writeRuleSection(database.pool, OWNER_ID, section('luxoft'), {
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
    await writeRuleSection(database.pool, OWNER_ID, section('salary'), {
      salary_min_monthly: 15000,
      mid_level_without_salary: false,
    });

    const { rows } = await database.pool.query('select user_id from settings where user_id = $1', [
      other,
    ]);

    expect(rows).toEqual([]);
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
