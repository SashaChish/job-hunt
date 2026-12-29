import { z } from 'zod';
import { BOARD_NAMES, type BoardName, type CareerBoardKey } from '@/core/constants/boards';
import { ROUTES } from '@/core/constants/routes';
import { RULE_SECTIONS, toRuleSection, type RuleSection } from '@/core/schemas/ruleSections';
import { toStringList } from '@/core/utils/fieldValues';

const SEARCH_OF_WORDS = 'The words of the Role section, one search per word.';
const SEARCH_OF_CATEGORIES =
  'Its own categories that match the words and skills of the Role section.';
const SUMMARY_OF_ROLE_WORDS = 'Role words';
const SUMMARY_OF_ROLE_WORDS_AND_LEVELS = 'Role words and levels';

interface BoardSearch {
  readonly text: string;
  readonly summary: string;
}

export type GeneralFieldId = (typeof RULE_SECTIONS)[number]['fields'][number]['id'];

interface AskedBoardSettings {
  readonly search: BoardSearch;
  readonly picks: readonly GeneralFieldId[];
}

interface SearchBoardSettings extends AskedBoardSettings {
  readonly kind: 'search';
  readonly key: string;
  readonly note: string;
}

interface CompanyBoardSettings extends AskedBoardSettings {
  readonly kind: 'company';
  readonly key: string;
  readonly note: string;
}

interface CareerBoardSettings {
  readonly kind: 'career';
  readonly key: CareerBoardKey;
  readonly note: string;
  readonly pageAddress: string;
}

type BoardSettings = SearchBoardSettings | CompanyBoardSettings | CareerBoardSettings;

export type SearchBoard = SearchBoardSettings & { readonly name: BoardName };

export type CompanyBoard = CompanyBoardSettings & { readonly name: BoardName };

export type AskedBoard = SearchBoard | CompanyBoard;

export type CareerBoard = CareerBoardSettings & { readonly name: BoardName };

export type Board = AskedBoard | CareerBoard;

const SETTINGS = {
  'No Fluff Jobs': {
    kind: 'search',
    key: 'nofluffjobs',
    note: 'A Polish board that states the pay in every ad.',
    search: { text: SEARCH_OF_CATEGORIES, summary: SUMMARY_OF_ROLE_WORDS_AND_LEVELS },
    picks: ['role.titles_any', 'role.skills_core', 'level.accepted', 'location.hybrid_cities'],
  },
  'JustJoin.it': {
    kind: 'search',
    key: 'justjoin',
    note: 'A Polish board. Its categories are technologies: javascript also covers the frontend and the Node.js roles.',
    search: { text: SEARCH_OF_CATEGORIES, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any', 'role.skills_core'],
  },
  OnlyFrontendJobs: {
    kind: 'search',
    key: 'onlyfrontendjobs',
    note: 'A feed of frontend roles only. For another role it finds nothing, so switch it off.',
    search: {
      text: 'Nothing. The feed cannot be asked for anything.',
      summary: 'Frontend feed',
    },
    picks: [],
  },
  SolidJobs: {
    kind: 'search',
    key: 'solidjobs',
    note: 'A Polish board whose listing holds the whole ad.',
    search: {
      text: 'Nothing. A run reads every IT role, and the rules choose.',
      summary: 'Every IT role',
    },
    picks: [],
  },
  Bulldogjob: {
    kind: 'search',
    key: 'bulldogjob',
    note: 'A Polish board that is asked for specializations and technology tags, never for text.',
    search: {
      text: 'Its own specializations and technologies that match the words and skills of the Role section, at the levels accepted. With no match, every role at those levels.',
      summary: SUMMARY_OF_ROLE_WORDS_AND_LEVELS,
    },
    picks: ['role.titles_any', 'role.skills_core', 'level.accepted', 'location.hybrid_cities'],
  },
  'Pracuj.pl': {
    kind: 'search',
    key: 'pracuj',
    note: 'The largest Polish board.',
    search: { text: SEARCH_OF_WORDS, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any'],
  },
  'theprotocol.it': {
    kind: 'search',
    key: 'theprotocol',
    note: 'A Polish board for IT.',
    search: { text: SEARCH_OF_WORDS, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any'],
  },
  Greenhouse: {
    kind: 'career',
    key: 'greenhouse',
    note: 'The job boards that companies run on Greenhouse.',
    pageAddress: 'https://job-boards.greenhouse.io/',
  },
  Lever: {
    kind: 'career',
    key: 'lever',
    note: 'The job boards that companies run on Lever.',
    pageAddress: 'https://jobs.lever.co/',
  },
  Ashby: {
    kind: 'career',
    key: 'ashby',
    note: 'The job boards that companies run on Ashby.',
    pageAddress: 'https://jobs.ashbyhq.com/',
  },
  Luxoft: {
    kind: 'company',
    key: 'luxoft',
    note: 'The career page of one company.',
    search: { text: SEARCH_OF_WORDS, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any'],
  },
} satisfies Record<BoardName, BoardSettings>;

export const BOARDS: readonly Board[] = BOARD_NAMES.map((name) => ({ name, ...SETTINGS[name] }));

export const SEARCH_BOARDS: readonly SearchBoard[] = BOARDS.filter(
  (board): board is SearchBoard => board.kind === 'search',
);

export const COMPANY_BOARDS: readonly CompanyBoard[] = BOARDS.filter(
  (board): board is CompanyBoard => board.kind === 'company',
);

export const CAREER_BOARDS: readonly CareerBoard[] = BOARDS.filter(
  (board): board is CareerBoard => board.kind === 'career',
);

export const careerPageUrl = ({ pageAddress }: CareerBoard, token: string): string =>
  `${pageAddress}${encodeURIComponent(token)}`;

export const boardOf = (key: string): Board | undefined =>
  BOARDS.find(({ key: boardKey }) => boardKey === key);

export interface GeneralField {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

const GENERAL_FIELDS: readonly GeneralField[] = RULE_SECTIONS.flatMap(({ id, fields }) =>
  fields.map((field) => ({ id: field.id, label: field.label, href: ROUTES.settingsSection(id) })),
);

export const generalFieldOf = (id: string): GeneralField | undefined =>
  GENERAL_FIELDS.find((field) => field.id === id);

export const BOARD_SWITCH_SECTION: RuleSection = toRuleSection({
  id: 'boards',
  title: 'Boards',
  note: 'A board that is switched off is not read at the next run.',
  fields: [
    {
      id: 'disabled_boards',
      label: 'Boards to read',
      kind: 'stringList',
      schema: z.array(z.enum(BOARD_NAMES)).default([]),
    },
  ],
  rule: {
    isValid: (values) => toStringList(values['disabled_boards']).length < BOARD_NAMES.length,
    message: 'Keep at least one board on.',
    path: 'disabled_boards',
  },
});

export const EDITABLE_SECTIONS: readonly RuleSection[] = [BOARD_SWITCH_SECTION, ...RULE_SECTIONS];

export const ruleSectionOf = (id: string): RuleSection | undefined =>
  EDITABLE_SECTIONS.find(({ id: sectionId }) => sectionId === id);

export const isBoardOn = (name: BoardName, disabledBoards: readonly string[]): boolean =>
  !disabledBoards.includes(name);
