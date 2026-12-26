import { describe, expect, it } from 'vitest';
import { BOARD_NAMES } from '@/core/constants/boards';
import {
  BOARDS,
  BOARD_SECTIONS,
  BOARD_SWITCH_SECTION,
  EDITABLE_SECTIONS,
  boardOf,
  generalFieldOf,
  isBoardOn,
  ruleSectionOf,
} from '@/core/schemas/boards';
import {
  RULE_SECTIONS,
  listField,
  toRuleSection,
  type RuleSection,
} from '@/core/schemas/ruleSections';
import { describeIssue } from '@/core/utils/errors';
import { valueAt } from '@/server/db/settings';
import { makeScriptConfig } from '@/test/dayFixture';

const BOARD_KEYS = [
  'nofluffjobs',
  'justjoin',
  'onlyfrontendjobs',
  'solidjobs',
  'bulldogjob',
  'pracuj',
  'theprotocol',
  'luxoft',
  'greenhouse',
  'lever',
  'ashby',
];

/** The board's values in a complete config, under the paths its fields name. */
const storedValuesOf = (
  config: Record<string, unknown>,
  boardKey: string,
): Record<string, unknown> => {
  const section = ruleSectionOf(boardKey);
  if (section === undefined) throw new Error(`There is no board ${boardKey}.`);
  return Object.fromEntries(section.fields.map(({ id }) => [id, valueAt(config, id.split('.'))]));
};

/** The first problem of values that are not in the expected shape, as the page shows it. */
const problemIn = (section: RuleSection | undefined, values: Record<string, unknown>): string => {
  const parsed = section?.valuesSchema.safeParse(values);
  return parsed === undefined || parsed.success ? '' : describeIssue(parsed.error);
};

describe('boards', () => {
  it('declares one board per name of BOARD_NAMES, in that order', () => {
    expect(BOARDS.map(({ name }) => name)).toEqual([...BOARD_NAMES]);
    expect(BOARD_SECTIONS.map(({ title }) => title)).toEqual([...BOARD_NAMES]);
  });

  it('gives every board its own key, and no section of the page shares an id', () => {
    expect(BOARDS.map(({ key }) => key)).toEqual(BOARD_KEYS);
    const ids = EDITABLE_SECTIONS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.slice(0, BOARD_KEYS.length + 1)).toEqual(['boards', ...BOARD_KEYS]);
    expect(ids.slice(BOARD_KEYS.length + 1)).toEqual(RULE_SECTIONS.map(({ id }) => id));
  });

  it('finds a board by its key, and nothing for a key that is not one', () => {
    expect(boardOf('pracuj')?.name).toBe('Pracuj.pl');
    expect(boardOf('holidays')).toBeUndefined();
    expect(boardOf('')).toBeUndefined();
  });

  it("keeps the fields of a board under that board's key of the rules", () => {
    const outside = BOARDS.flatMap(({ key, fields }) =>
      fields.filter(({ id }) => !id.startsWith(`${key}.`)).map(({ id }) => id),
    );
    expect(outside).toEqual([]);
    const all = BOARDS.flatMap(({ fields }) => fields.map(({ id }) => id));
    expect(new Set(all).size).toBe(all.length);
  });

  it('accepts the stored values of every board in a complete config, which catches a misspelled path', () => {
    const config = makeScriptConfig();
    for (const { key, name } of BOARDS) {
      expect(problemIn(ruleSectionOf(key), storedValuesOf(config, key)), name).toBe('');
    }
  });

  it('reads a field that names a key the rules lack as a problem, not as its default', () => {
    const misspelled = toRuleSection({
      id: 'nofluffjobs',
      title: 'No Fluff Jobs',
      note: '',
      fields: [listField('nofluffjobs.category', 'Category')],
    });
    expect(problemIn(misspelled, storedValuesOf(makeScriptConfig(), 'nofluffjobs'))).toBe(
      'nofluffjobs.category: This setting has not been set.',
    );
  });

  it('refuses a category that is empty or not one of the board, and a list a board cannot work without', () => {
    expect(problemIn(ruleSectionOf('solidjobs'), { 'solidjobs.categories': [] })).toBe(
      'solidjobs.categories: Tick at least one category.',
    );
    expect(
      problemIn(ruleSectionOf('solidjobs'), { 'solidjobs.categories': ['Developer', 'Tester'] }),
    ).toBe('');
    expect(problemIn(ruleSectionOf('solidjobs'), { 'solidjobs.categories': ['Frontend'] })).toBe(
      'solidjobs.categories.0: Choose one of the listed values.',
    );
    expect(problemIn(ruleSectionOf('nofluffjobs'), { 'nofluffjobs.categories': [] })).toBe(
      'nofluffjobs.categories: Tick at least one category.',
    );
    expect(
      problemIn(ruleSectionOf('nofluffjobs'), { 'nofluffjobs.categories': ['Frontend'] }),
    ).toBe('nofluffjobs.categories.0: Choose one of the listed values.');
    expect(
      problemIn(ruleSectionOf('justjoin'), { 'justjoin.categories': ['javascript', 'javascript'] }),
    ).toBe('');
    expect(problemIn(ruleSectionOf('luxoft'), { 'luxoft.keywords': [' '] })).toBe(
      'luxoft.keywords: Add at least one entry.',
    );
  });

  it('offers the words of its board as chips, each once, and takes several of them', () => {
    for (const board of BOARDS) {
      for (const field of board.fields.filter(({ kind }) => kind === 'choiceList')) {
        const values = (field.options ?? []).map(({ value }) => value);
        expect(values.length > 0, field.id).toBe(true);
        expect(new Set(values).size, field.id).toBe(values.length);
        expect(problemIn(ruleSectionOf(board.key), { [field.id]: values }), field.id).toBe('');
      }
    }
    expect(boardOf('nofluffjobs')?.fields[0]?.options?.map(({ value }) => value)).toContain(
      'frontend',
    );
    expect(boardOf('justjoin')?.fields[0]?.options?.map(({ value }) => value)).toContain(
      'javascript',
    );
    expect(boardOf('solidjobs')?.fields[0]?.options?.map(({ value }) => value)).toContain(
      'Developer',
    );
  });

  it('keeps a token and a name for each company of a career page', () => {
    const greenhouse = ruleSectionOf('greenhouse');
    expect(
      problemIn(greenhouse, {
        'greenhouse.companies': { flix: 'Flix', 'cscgeneration-2': 'CSC Generation' },
      }),
    ).toBe('');
    expect(problemIn(greenhouse, { 'greenhouse.companies': {} })).toBe('');
    expect(problemIn(greenhouse, { 'greenhouse.companies': { '  ': 'Flix' } })).not.toBe('');
    expect(problemIn(greenhouse, { 'greenhouse.companies': { flix: '' } })).not.toBe('');
    expect(problemIn(greenhouse, { 'greenhouse.companies': ['Flix'] })).not.toBe('');
    expect(
      ['greenhouse', 'lever', 'ashby'].map((key) => ruleSectionOf(key)?.fields[0]?.id),
    ).toEqual(['greenhouse.companies', 'lever.companies', 'ashby.companies']);
  });

  it('gives every board the same card: a search, then at most the companies, under the same two labels', () => {
    for (const board of BOARDS) {
      const labels = [
        ...(board.search.kind === 'none' ? [] : ['Search for']),
        ...(board.companies === undefined ? [] : ['Companies to read']),
      ];
      expect(
        board.fields.map(({ label }) => label),
        board.key,
      ).toEqual(labels);
      expect(
        board.fields.map(({ id }) => id.split('.')[0]),
        board.key,
      ).toEqual(board.fields.map(() => board.key));
      if (board.search.kind === 'categories') {
        expect(board.search.field.kind, board.key).toBe('choiceList');
        expect(board.search.field.id.startsWith(`${board.key}.`), board.key).toBe(true);
      }
      if (board.search.kind === 'words')
        expect(board.search.field.kind, board.key).toBe('searchWords');
    }
  });

  it('names the fields of the General tab that a run also asks a board for', () => {
    expect(boardOf('nofluffjobs')?.alsoAsked).toEqual(['level.accepted', 'location.hybrid_cities']);
    expect(boardOf('bulldogjob')?.alsoAsked).toEqual(['level.accepted', 'location.hybrid_cities']);
    expect(boardOf('justjoin')?.alsoAsked).toEqual([]);
    expect(generalFieldOf('level.accepted')).toEqual({
      id: 'level.accepted',
      label: 'Levels accepted',
      href: '/settings/general/level',
    });
    expect(generalFieldOf('nowhere')).toBeUndefined();
  });

  it('is a section with no field for a board that has nothing to set', () => {
    for (const key of ['onlyfrontendjobs', 'bulldogjob']) {
      expect(ruleSectionOf(key)?.fields).toEqual([]);
      expect(ruleSectionOf(key)?.valuesSchema.parse({})).toEqual({});
    }
  });

  it('refuses a board the script does not know, and switching every board off', () => {
    expect(problemIn(BOARD_SWITCH_SECTION, { disabled_boards: ['LinkedIn'] })).not.toBe('');
    expect(problemIn(BOARD_SWITCH_SECTION, { disabled_boards: [...BOARD_NAMES] })).toBe(
      'disabled_boards: Keep at least one board on.',
    );
    expect(problemIn(BOARD_SWITCH_SECTION, { disabled_boards: [BOARD_NAMES[0]] })).toBe('');
    expect(BOARD_SWITCH_SECTION.valuesSchema.parse({})).toEqual({ disabled_boards: [] });
  });

  it('says whether a board is read', () => {
    expect(isBoardOn('Luxoft', ['Luxoft'])).toBe(false);
    expect(isBoardOn('Luxoft', ['No Fluff Jobs'])).toBe(true);
    expect(isBoardOn('No Fluff Jobs', [])).toBe(true);
  });

  it('finds the section of the switch, of a board and of a general section, and nothing else', () => {
    expect(ruleSectionOf('boards')).toBe(BOARD_SWITCH_SECTION);
    expect(ruleSectionOf('nofluffjobs')).toBe(BOARD_SECTIONS[0]);
    expect(ruleSectionOf('salary')).toBe(RULE_SECTIONS.find(({ id }) => id === 'salary'));
    expect(ruleSectionOf('holidays')).toBeUndefined();
    expect(ruleSectionOf('')).toBeUndefined();
  });
});
