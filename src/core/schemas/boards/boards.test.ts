import { describe, expect, it } from 'vitest';
import { BOARD_NAMES, CAREER_BOARD_KEYS } from '@/core/constants/boards';
import {
  BOARDS,
  BOARD_SWITCH_SECTION,
  CAREER_BOARDS,
  COMPANY_BOARDS,
  EDITABLE_SECTIONS,
  SEARCH_BOARDS,
  boardOf,
  careerPageUrl,
  generalFieldOf,
  isBoardOn,
  ruleSectionOf,
} from '@/core/schemas/boards';
import { RULE_SECTIONS, type RuleSection } from '@/core/schemas/ruleSections';
import { describeIssue } from '@/core/utils/errors';

const BOARD_KEYS = [
  'nofluffjobs',
  'justjoin',
  'onlyfrontendjobs',
  'solidjobs',
  'bulldogjob',
  'pracuj',
  'theprotocol',
  'greenhouse',
  'lever',
  'ashby',
  'luxoft',
];

const problemIn = (section: RuleSection | undefined, values: Record<string, unknown>): string => {
  const parsed = section?.valuesSchema.safeParse(values);
  return parsed === undefined || parsed.success ? '' : describeIssue(parsed.error);
};

describe('boards', () => {
  it('declares one board per name of BOARD_NAMES, in that order', () => {
    expect(BOARDS.map(({ name }) => name)).toEqual([...BOARD_NAMES]);
  });

  it('gives every board its own key, and the page edits the switch and the general sections only', () => {
    expect(BOARDS.map(({ key }) => key)).toEqual(BOARD_KEYS);
    expect(EDITABLE_SECTIONS.map(({ id }) => id)).toEqual([
      'boards',
      ...RULE_SECTIONS.map(({ id }) => id),
    ]);
  });

  it('splits the boards into search boards, career pages and the company pages of one company', () => {
    expect(CAREER_BOARDS.map(({ key }) => key)).toEqual([...CAREER_BOARD_KEYS]);
    expect(COMPANY_BOARDS.map(({ key }) => key)).toEqual(['luxoft']);
    expect([...SEARCH_BOARDS, ...CAREER_BOARDS, ...COMPANY_BOARDS].map(({ key }) => key)).toEqual(
      BOARD_KEYS,
    );
    for (const board of [...SEARCH_BOARDS, ...COMPANY_BOARDS]) {
      expect(board.search.text !== '' && board.search.summary !== '', board.key).toBe(true);
    }
  });

  it('links a company to its page on the platform, with the token as one part of the path', () => {
    const [greenhouse, lever, ashby] = CAREER_BOARDS;
    if (greenhouse === undefined || lever === undefined || ashby === undefined)
      throw new Error('There are three career pages.');
    expect(careerPageUrl(greenhouse, 'gitlab')).toBe('https://job-boards.greenhouse.io/gitlab');
    expect(careerPageUrl(lever, 'swingdev')).toBe('https://jobs.lever.co/swingdev');
    expect(careerPageUrl(ashby, 'a/b')).toBe('https://jobs.ashbyhq.com/a%2Fb');
  });

  it('finds a board by its key, and nothing for a key that is not one', () => {
    expect(boardOf('pracuj')?.name).toBe('Pracuj.pl');
    expect(boardOf('holidays')).toBeUndefined();
    expect(boardOf('')).toBeUndefined();
  });

  it('names the fields of the General tab that a run takes from when it asks a board', () => {
    const picksOf = (key: string) => SEARCH_BOARDS.find((board) => board.key === key)?.picks;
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
    for (const board of [...SEARCH_BOARDS, ...COMPANY_BOARDS]) {
      for (const id of board.picks) expect(generalFieldOf(id)?.id, `${board.key}: ${id}`).toBe(id);
    }
    expect(generalFieldOf('nowhere')).toBeUndefined();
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

  it('finds the section of the switch and of a general section, and nothing else', () => {
    expect(ruleSectionOf('boards')).toBe(BOARD_SWITCH_SECTION);
    expect(ruleSectionOf('nofluffjobs')).toBeUndefined();
    expect(ruleSectionOf('salary')).toBe(RULE_SECTIONS.find(({ id }) => id === 'salary'));
    expect(ruleSectionOf('holidays')).toBeUndefined();
    expect(ruleSectionOf('')).toBeUndefined();
  });
});
