import { describe, expect, it } from 'vitest';
import { BOARD_NAMES } from '@/core/constants/boards';
import { makeScriptConfig } from '@/core/schemas/dayFixture';
import { valueAt } from '@/core/store/settings';
import { describeIssue } from '@/core/utils/errors';
import { RULE_SECTIONS, SECTION_IDS, settingsChangeSchema, type SectionId } from './ruleSections';

const section = (sectionId: SectionId) => {
  const found = RULE_SECTIONS.find(({ id }) => id === sectionId);
  if (!found) throw new Error(`There is no section ${sectionId}.`);
  return found;
};

const parsedValuesOf = (config: Record<string, unknown>, sectionId: SectionId) =>
  section(sectionId).valuesSchema.safeParse(
    Object.fromEntries(
      section(sectionId).fields.map((field) => [field.id, valueAt(config, field.id.split('.'))]),
    ),
  );

/** The first problem of values that are not in the expected shape, as the page shows it. */
const problemOf = (sectionId: SectionId, values: Record<string, unknown>): string => {
  const parsed = section(sectionId).valuesSchema.safeParse(values);
  return parsed.success ? '' : describeIssue(parsed.error);
};

const TERMS = {
  'nofluffjobs.categories': ['frontend'],
  'justjoin.categories': ['javascript'],
  'solidjobs.category': 'Developer',
  'bulldogjob.levels': ['senior'],
  'pracuj.keywords': ['frontend'],
  'theprotocol.keywords': ['frontend'],
  'luxoft.keywords': ['React'],
  required_title_words_any: ['frontend'],
  excluded_title_words: [],
};

const SALARY = { salary_min_monthly: 14000, mid_level_without_salary: false };

describe('rule sections', () => {
  it('lists every section once, in the order of the page', () => {
    expect(RULE_SECTIONS.map(({ id }) => id)).toEqual([...SECTION_IDS]);
    const fieldIds = RULE_SECTIONS.flatMap(({ fields }) => fields.map(({ id }) => id));
    expect(new Set(fieldIds).size).toBe(fieldIds.length);
  });

  it('accepts every section of a complete config, which catches a misspelled path', () => {
    const config = makeScriptConfig();
    for (const { id } of RULE_SECTIONS) {
      expect(parsedValuesOf(config, id).success, id).toBe(true);
    }
  });

  it('holds only the edited keys of the section', () => {
    const terms = parsedValuesOf(makeScriptConfig(), 'search-terms');
    expect(terms.success && terms.data['nofluffjobs.categories']).toEqual(['frontend']);
    expect(terms.success && Object.keys(terms.data)).toEqual(Object.keys(TERMS));
  });

  it('trims entries and drops the empty ones', () => {
    const location = section('location').valuesSchema.parse({
      eligible_location_words: ['  poland ', ''],
      hybrid_cities: ['Kraków', '   ', 'Warszawa'],
    });
    expect(location).toEqual({
      eligible_location_words: ['poland'],
      hybrid_cities: ['Kraków', 'Warszawa'],
    });
  });

  it('refuses a list the script cannot work without', () => {
    expect(problemOf('location', { eligible_location_words: ['poland'], hybrid_cities: [] })).toBe(
      'hybrid_cities: Add at least one entry.',
    );
    expect(problemOf('search-terms', { ...TERMS, 'nofluffjobs.categories': [' '] })).toBe(
      'nofluffjobs.categories: Add at least one entry.',
    );
    expect(problemOf('search-terms', { ...TERMS, excluded_title_words: [] })).toBe('');
  });

  it('refuses an entry that is empty or too long', () => {
    expect(problemOf('search-terms', { ...TERMS, excluded_title_words: ['x'.repeat(101)] })).toBe(
      'excluded_title_words.0: An entry has at most 100 characters.',
    );
    expect(problemOf('search-terms', { ...TERMS, 'solidjobs.category': '  ' })).toBe(
      'solidjobs.category: An entry cannot be empty.',
    );
  });

  it('says when a setting has not been set, or is not a list', () => {
    expect(problemOf('location', { eligible_location_words: ['poland'] })).toBe(
      'hybrid_cities: This setting has not been set.',
    );
    expect(
      problemOf('location', { eligible_location_words: ['poland'], hybrid_cities: 'Kraków' }),
    ).toBe('hybrid_cities: This setting is not a list.');
    expect(problemOf('location', { eligible_location_words: ['poland'], hybrid_cities: [1] })).toBe(
      'hybrid_cities.0: Invalid input: expected string, received number',
    );
  });

  it('refuses a number that is not a whole number of at least zero', () => {
    expect(problemOf('salary', { ...SALARY, salary_min_monthly: -1 })).toBe(
      'salary_min_monthly: Enter 0 or more.',
    );
    expect(problemOf('salary', { ...SALARY, salary_min_monthly: 14000.5 })).toBe(
      'salary_min_monthly: Enter a whole number.',
    );
    expect(problemOf('salary', { ...SALARY, salary_min_monthly: null })).toBe(
      'salary_min_monthly: Enter a whole number.',
    );
    expect(problemOf('salary', { ...SALARY, salary_min_monthly: 0 })).toBe('');
  });

  it('refuses years of experience the wrong way round', () => {
    const seniority = {
      seniorities: ['Senior'],
      senior_title_words: ['senior'],
      junior_title_words: ['junior'],
      required_years_min: 6,
      required_years_max: 3,
    };
    expect(problemOf('seniority', seniority)).toBe(
      'required_years_max: The maximum cannot be below the minimum.',
    );
    expect(problemOf('seniority', { ...seniority, required_years_max: 6 })).toBe('');
  });

  it('refuses a board the script does not know, and switching every board off', () => {
    expect(problemOf('boards', { disabled_boards: ['LinkedIn'] })).not.toBe('');
    expect(problemOf('boards', { disabled_boards: [...BOARD_NAMES] })).toBe(
      'disabled_boards: Keep at least one board on.',
    );
    expect(problemOf('boards', { disabled_boards: [BOARD_NAMES[0]] })).toBe('');
  });

  it('gives the keys the script reads with a fallback the fallback of the script', () => {
    expect(section('salary').valuesSchema.parse({ salary_min_monthly: 14000 })).toEqual({
      salary_min_monthly: 14000,
      mid_level_without_salary: false,
    });
    expect(section('freshness').valuesSchema.parse({})).toEqual({ max_posting_age_days: 0 });
    expect(section('boards').valuesSchema.parse({})).toEqual({ disabled_boards: [] });
  });

  it('accepts a change for a known section only', () => {
    expect(settingsChangeSchema.safeParse({ section: 'salary', values: {} }).success).toBe(true);
    expect(settingsChangeSchema.safeParse({ section: 'holidays', values: {} }).success).toBe(false);
    expect(settingsChangeSchema.safeParse({ section: 'salary' }).success).toBe(false);
    expect(settingsChangeSchema.safeParse({ section: 'salary', values: [] }).success).toBe(false);
  });
});
