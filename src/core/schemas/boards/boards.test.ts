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
const CAREER_PAGES = ['greenhouse', 'lever', 'ashby'];

const storedValuesOf = (
  config: Record<string, unknown>,
  boardKey: string,
): Record<string, unknown> => {
  const section = ruleSectionOf(boardKey);
  if (section === undefined) throw new Error(`There is no board ${boardKey}.`);
  return Object.fromEntries(section.fields.map(({ id }) => [id, valueAt(config, id.split('.'))]));
};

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
      id: 'lever',
      title: 'Lever',
      note: '',
      fields: [listField('lever.company', 'Company')],
    });
    expect(problemIn(misspelled, storedValuesOf(makeScriptConfig(), 'lever'))).toBe(
      'lever.company: This setting has not been set.',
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

  it('gives every board the same card: what a run asks it for, then at most the companies', () => {
    for (const board of BOARDS) {
      const isCareerPage = CAREER_PAGES.includes(board.key);
      expect(
        board.fields.map(({ label }) => label),
        board.key,
      ).toEqual(isCareerPage ? ['Companies to read'] : []);
      expect(board.search.text !== '' && board.search.summary !== '', board.key).toBe(true);
    }
  });

  it('names the fields of the General tab that a run takes from when it asks a board', () => {
    const picksOf = (key: string) => boardOf(key)?.picks;
    expect(picksOf('nofluffjobs')).toEqual([
      'role.titles_any',
      'role.skills_core',
      'level.accepted',
      'location.hybrid_cities',
    ]);
    expect(picksOf('bulldogjob')).toEqual(picksOf('nofluffjobs'));
    expect(picksOf('justjoin')).toEqual(['role.titles_any', 'role.skills_core']);
    expect(picksOf('pracuj')).toEqual(['role.titles_any']);
    expect(picksOf('solidjobs')).toEqual([]);
    expect(picksOf('lever')).toEqual([]);
    for (const board of BOARDS) {
      for (const id of board.picks) expect(generalFieldOf(id)?.id, `${board.key}: ${id}`).toBe(id);
    }
    expect(generalFieldOf('nowhere')).toBeUndefined();
  });

  it('is a section with no field for every board but a career page', () => {
    for (const { key } of BOARDS.filter(({ companies }) => companies === undefined)) {
      expect(ruleSectionOf(key)?.fields, key).toEqual([]);
      expect(ruleSectionOf(key)?.valuesSchema.parse({}), key).toEqual({});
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
