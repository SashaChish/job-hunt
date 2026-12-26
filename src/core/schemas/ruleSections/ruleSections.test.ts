import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { LANGUAGES } from '@/core/constants/languages';
import { LEVELS } from '@/core/constants/levels';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';
import { ROLE_PRESETS, rolePresetOf } from '@/core/constants/rolePresets';
import { describeIssue } from '@/core/utils/errors';
import { uniqueSpellings } from '@/core/utils/wordKey';
import { valueAt } from '@/server/db/settings';
import { makeScriptConfig } from '@/test/dayFixture';
import {
  blankValuesOf,
  checkboxField,
  choiceListField,
  listField,
  numberField,
  pairsField,
  RULE_SECTIONS,
  SECTION_IDS,
  settingsChangeSchema,
  textField,
  toRuleSection,
  type SectionId,
} from './index';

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

const ROLE = {
  'role.titles_any': ['frontend'],
  'role.titles_none': ['intern'],
  'role.skills_core': ['React'],
  'role.skills_other': ['Angular'],
};

const PAY = { 'pay.min_monthly': 14000, 'pay.keep_without_pay': false };

describe('rule sections', () => {
  it('lists every section once, in the order of the page', () => {
    expect(RULE_SECTIONS.map(({ id }) => id)).toEqual([...SECTION_IDS]);
    const fieldIds = RULE_SECTIONS.flatMap(({ fields }) => fields.map(({ id }) => id));
    expect(new Set(fieldIds).size).toBe(fieldIds.length);
  });

  it('accepts every section of a complete config, which catches a misspelled path', () => {
    const config = makeScriptConfig();
    for (const id of SECTION_IDS) {
      expect(parsedValuesOf(config, id).success, id).toBe(true);
    }
  });

  it('holds only the edited keys of the section', () => {
    const role = parsedValuesOf(makeScriptConfig(), 'role');
    expect(role.success && role.data['role.titles_any']).toEqual(['frontend', 'react']);
    expect(role.success && Object.keys(role.data)).toEqual(Object.keys(ROLE));
  });

  it('reads every path of a field as a path into the rules of its section', () => {
    for (const { id: sectionId, fields } of RULE_SECTIONS) {
      for (const { id } of fields) expect(id.split('.')[0], id).toBe(sectionId);
    }
  });

  it('trims entries and drops the empty ones', () => {
    const location = section('location').valuesSchema.parse({
      'location.remote_regions': ['poland'],
      'location.remote_words': ['  polska ', ''],
      'location.hybrid_cities': ['Kraków', '   ', 'Warszawa'],
      'location.onsite_cities': [],
    });
    expect(location).toEqual({
      'location.remote_regions': ['poland'],
      'location.remote_words': ['polska'],
      'location.hybrid_cities': ['Kraków', 'Warszawa'],
      'location.onsite_cities': [],
    });
  });

  it('keeps one entry of several that are spelled the same, the first', () => {
    const role = section('role').valuesSchema.parse({
      'role.titles_any': ['frontend', 'Front-end', 'front end', 'React'],
      'role.titles_none': ['intern'],
      'role.skills_core': ['Next.js', 'Next JS', 'React.js'],
      'role.skills_other': [],
    });
    expect(role).toEqual({
      'role.titles_any': ['frontend', 'React'],
      'role.titles_none': ['intern'],
      // A short name is the script's to know: React.js stays beside React, Next JS does not beside Next.js.
      'role.skills_core': ['Next.js', 'React.js'],
      'role.skills_other': [],
    });
  });

  it('refuses a list the script cannot work without', () => {
    expect(problemOf('role', { ...ROLE, 'role.titles_any': [' '] })).toBe(
      'role.titles_any: Add at least one entry.',
    );
    expect(problemOf('role', { ...ROLE, 'role.titles_none': [] })).toBe('');
    expect(problemOf('role', { ...ROLE, 'role.skills_core': [] })).toBe('');
  });

  it('refuses an entry that is empty or too long', () => {
    expect(
      problemOf('role', { ...ROLE, 'role.titles_none': ['x'.repeat(MAX_RULE_ENTRY_LENGTH + 1)] }),
    ).toBe(`role.titles_none.0: An entry has at most ${MAX_RULE_ENTRY_LENGTH} characters.`);
  });

  it('says when a setting has not been set, or is not a list', () => {
    const withoutCities = {
      'location.remote_regions': ['poland'],
      'location.remote_words': [],
      'location.onsite_cities': [],
    };
    expect(problemOf('location', withoutCities)).toBe(
      'location.hybrid_cities: This setting has not been set.',
    );
    expect(problemOf('location', { ...withoutCities, 'location.hybrid_cities': 'Kraków' })).toBe(
      'location.hybrid_cities: This setting is not a list.',
    );
    expect(problemOf('location', { ...withoutCities, 'location.hybrid_cities': [1] })).toBe(
      'location.hybrid_cities.0: Invalid input: expected string, received number',
    );
    expect(problemOf('location', { ...withoutCities, 'location.remote_regions': 'poland' })).toBe(
      'location.remote_regions: This setting is not a list.',
    );
  });

  it('refuses a number that is not a whole number of at least zero', () => {
    expect(problemOf('pay', { ...PAY, 'pay.min_monthly': -1 })).toBe(
      'pay.min_monthly: Enter 0 or more.',
    );
    expect(problemOf('pay', { ...PAY, 'pay.min_monthly': 14000.5 })).toBe(
      'pay.min_monthly: Enter a whole number.',
    );
    expect(problemOf('pay', { ...PAY, 'pay.min_monthly': null })).toBe(
      'pay.min_monthly: Enter a whole number.',
    );
    expect(problemOf('pay', { ...PAY, 'pay.min_monthly': 0 })).toBe('');
    expect(problemOf('pay', { 'pay.min_monthly': 14000 })).toBe(
      'pay.keep_without_pay: Invalid input: expected boolean, received undefined',
    );
  });

  it('takes only the levels of the ladder, and at least one', () => {
    const level = { 'level.max_years_asked': 6 };
    expect(problemOf('level', { ...level, 'level.accepted': ['mid', 'senior'] })).toBe('');
    expect(problemOf('level', { ...level, 'level.accepted': ['Middle'] })).toBe(
      'level.accepted.0: Choose one of the listed values.',
    );
    expect(problemOf('level', { ...level, 'level.accepted': [] })).toBe(
      'level.accepted: Tick at least one level.',
    );
    expect(LEVELS).toEqual(['trainee', 'junior', 'mid', 'senior', 'lead', 'expert', 'manager']);
  });

  it('takes only the languages of the list, and at least one', () => {
    expect(problemOf('languages', { 'languages.spoken': ['en', 'uk', 'ru'] })).toBe('');
    expect(problemOf('languages', { 'languages.spoken': ['ua'] })).toBe(
      'languages.spoken.0: Choose one of the listed values.',
    );
    expect(problemOf('languages', { 'languages.spoken': [] })).toBe(
      'languages.spoken: Tick at least one language.',
    );
    expect(LANGUAGES.map(({ code }) => code)).toEqual([
      'en',
      'pl',
      'uk',
      'ru',
      'de',
      'fr',
      'es',
      'it',
      'pt',
      'nl',
      'cs',
      'sk',
      'hu',
      'ro',
      'tr',
      'sv',
      'no',
      'da',
      'fi',
      'lt',
      'lv',
      'et',
      'el',
      'bg',
      'hr',
      'sr',
      'sl',
      'be',
      'zh',
      'ja',
      'ko',
      'ar',
      'hi',
    ]);
  });

  it('takes only the regions, several or none', () => {
    const rest = {
      'location.remote_words': [],
      'location.hybrid_cities': [],
      'location.onsite_cities': [],
    };
    expect(problemOf('location', { ...rest, 'location.remote_regions': [] })).toBe('');
    expect(problemOf('location', { ...rest, 'location.remote_regions': ['atlantis'] })).toBe(
      'location.remote_regions.0: Choose one of the listed values.',
    );
  });

  it('has a starter on the Role section, and on no other', () => {
    const starters = RULE_SECTIONS.filter(({ starter }) => starter !== undefined);
    expect(starters.map(({ id }) => id)).toEqual(['role']);
    const { starter } = section('role');
    expect(
      starter && [starter.titlesAny, starter.titlesNone, starter.skillsCore, starter.skillsOther],
    ).toEqual(['role.titles_any', 'role.titles_none', 'role.skills_core', 'role.skills_other']);
  });

  it('accepts a change that names a section and holds its values and the values it replaces', () => {
    const change = (fields: Record<string, unknown>) =>
      settingsChangeSchema.safeParse(fields).success;
    expect(change({ section: 'pay', values: {}, expected: {} })).toBe(true);
    expect(change({ section: 'nofluffjobs', values: {}, expected: {} })).toBe(true);
    expect(change({ section: '', values: {}, expected: {} })).toBe(false);
    expect(change({ section: 'pay', expected: {} })).toBe(false);
    expect(change({ section: 'pay', values: [], expected: {} })).toBe(false);
    expect(change({ section: 'pay', values: {} })).toBe(false);
  });
});

describe('role presets', () => {
  it('has an id and a label of its own', () => {
    expect(new Set(ROLE_PRESETS.map(({ id }) => id)).size).toBe(ROLE_PRESETS.length);
    expect(new Set(ROLE_PRESETS.map(({ label }) => label)).size).toBe(ROLE_PRESETS.length);
  });

  it('gives a title to every family but Custom, which empties the lists', () => {
    for (const preset of ROLE_PRESETS) {
      expect(preset.titlesAny.length > 0, preset.id).toBe(preset.id !== 'custom');
    }
    expect(rolePresetOf('custom')).toEqual({
      id: 'custom',
      label: 'Custom (empties the four lists)',
      group: 'other',
      titlesAny: [],
      titlesNone: [],
      skillsCore: [],
      skillsOther: [],
    });
  });

  it('fills the lists of the Role section with entries it accepts', () => {
    const role = section('role');
    for (const preset of ROLE_PRESETS) {
      const parsed = role.valuesSchema.safeParse({
        'role.titles_any': preset.titlesAny.length > 0 ? preset.titlesAny : ['frontend'],
        'role.titles_none': preset.titlesNone,
        'role.skills_core': preset.skillsCore,
        'role.skills_other': preset.skillsOther,
      });
      expect(parsed.success, preset.id).toBe(true);
    }
  });

  it('holds one spelling of a word in each of its lists', () => {
    for (const preset of ROLE_PRESETS) {
      for (const list of [
        preset.titlesAny,
        preset.titlesNone,
        preset.skillsCore,
        preset.skillsOther,
      ]) {
        expect(uniqueSpellings(list), preset.id).toEqual(list);
      }
    }
  });

  it('names no level word as a title to exclude: the level rule reads them', () => {
    const levelWords = new Set([
      'junior',
      'intern',
      'trainee',
      'stażysta',
      'senior',
      'mid',
      'lead',
    ]);
    for (const preset of ROLE_PRESETS) {
      expect(
        preset.titlesNone.filter((word) => levelWords.has(word)),
        preset.id,
      ).toEqual([]);
    }
  });

  it('finds a preset by its id, and nothing for another id', () => {
    expect(rolePresetOf('frontend-react')?.label).toBe('Frontend (React)');
    expect(rolePresetOf('devops')?.group).toBe('engineering');
    expect(rolePresetOf('product')?.skillsCore).toEqual([]);
    expect(rolePresetOf('holidays')).toBeUndefined();
  });
});

describe('blankValuesOf', () => {
  it('gives each field what its editor shows empty, or the default of its schema', () => {
    const blank = toRuleSection({
      id: 'blank',
      title: 'Blank',
      note: '',
      fields: [
        listField('blank.words', 'Words'),
        textField('blank.text', 'Text'),
        numberField('blank.amount', 'Amount'),
        checkboxField('blank.flag', 'Flag'),
        choiceListField('blank.choices', 'Choices', [{ value: 'a', label: 'A' }]),
        pairsField('blank.companies', 'Companies'),
        listField('blank.defaulted', 'Defaulted', z.array(z.string()).default(['kept'])),
      ],
    });

    expect(blankValuesOf(blank)).toEqual({
      'blank.words': [],
      'blank.text': '',
      'blank.amount': null,
      'blank.flag': false,
      'blank.choices': [],
      'blank.companies': {},
      'blank.defaulted': ['kept'],
    });
  });

  it('gives a blank Pay section that Save refuses until a number is typed', () => {
    const result = section('pay').valuesSchema.safeParse(blankValuesOf(section('pay')));

    expect(result.success).toBe(false);
    expect(result.success ? '' : describeIssue(result.error)).toBe(
      'pay.min_monthly: Enter a whole number.',
    );
  });
});
