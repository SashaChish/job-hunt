import { z } from 'zod';
import { BOARD_NAMES, type BoardName } from '@/core/constants/boards';
import { ROUTES } from '@/core/constants/routes';
import {
  RULE_SECTIONS,
  pairsField,
  toRuleSection,
  type RuleField,
  type RuleSection,
} from '@/core/schemas/ruleSections';
import { toStringList } from '@/core/utils/fieldValues';

const COMPANIES_LABEL = 'Companies to read';
const SEARCH_OF_WORDS = 'The words of the Role section, one search per word.';
const SEARCH_OF_CATEGORIES =
  'Its own categories that match the words and skills of the Role section.';
const SUMMARY_OF_ROLE_WORDS = 'Role words';
const SUMMARY_OF_ROLE_WORDS_AND_LEVELS = 'Role words and levels';

/** What a run asks a board for. The owner sets nothing for it: a run takes it from the General tab. */
interface BoardSearch {
  /** The line of the card. */
  readonly text: string;
  /** The line of the list. */
  readonly summary: string;
}

export type GeneralFieldId = (typeof RULE_SECTIONS)[number]['fields'][number]['id'];

export interface BoardSettings {
  /** It is also the key of its row of the search rules. */
  readonly key: string;
  readonly note: string;
  readonly search: BoardSearch;
  /** Only a career page has it: the companies to read cannot come from the General tab. */
  readonly companies?: RuleField;
  /** The fields of the General tab a run takes from when it asks the board. */
  readonly picks: readonly GeneralFieldId[];
}

export interface Board extends BoardSettings {
  /** The name of the board in SOURCES and in disabled_boards. */
  readonly name: BoardName;
  readonly fields: readonly RuleField[];
}

const companiesField = (id: string): RuleField => pairsField(id, COMPANIES_LABEL);

const SETTINGS = {
  'No Fluff Jobs': {
    key: 'nofluffjobs',
    note: 'A Polish board that states the pay in every ad.',
    search: { text: SEARCH_OF_CATEGORIES, summary: SUMMARY_OF_ROLE_WORDS_AND_LEVELS },
    picks: ['role.titles_any', 'role.skills_core', 'level.accepted', 'location.hybrid_cities'],
  },
  'JustJoin.it': {
    key: 'justjoin',
    note: 'A Polish board. Its categories are technologies: javascript also covers the frontend and the Node.js roles.',
    search: { text: SEARCH_OF_CATEGORIES, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any', 'role.skills_core'],
  },
  OnlyFrontendJobs: {
    key: 'onlyfrontendjobs',
    note: 'A feed of frontend roles only. For another role it finds nothing, so switch it off.',
    search: {
      text: 'Nothing. The feed cannot be asked for anything.',
      summary: 'Frontend feed',
    },
    picks: [],
  },
  SolidJobs: {
    key: 'solidjobs',
    note: 'A Polish board whose listing holds the whole ad.',
    search: {
      text: 'Nothing. A run reads every IT role, and the rules choose.',
      summary: 'Every IT role',
    },
    picks: [],
  },
  Bulldogjob: {
    key: 'bulldogjob',
    note: 'A Polish board that is asked for specializations and technology tags, never for text.',
    search: {
      text: 'Its own specializations and technologies that match the words and skills of the Role section, at the levels accepted. With no match, every role at those levels.',
      summary: SUMMARY_OF_ROLE_WORDS_AND_LEVELS,
    },
    picks: ['role.titles_any', 'role.skills_core', 'level.accepted', 'location.hybrid_cities'],
  },
  'Pracuj.pl': {
    key: 'pracuj',
    note: 'The largest Polish board.',
    search: { text: SEARCH_OF_WORDS, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any'],
  },
  'theprotocol.it': {
    key: 'theprotocol',
    note: 'A Polish board for IT.',
    search: { text: SEARCH_OF_WORDS, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any'],
  },
  Luxoft: {
    key: 'luxoft',
    note: 'The career page of one company.',
    search: { text: SEARCH_OF_WORDS, summary: SUMMARY_OF_ROLE_WORDS },
    picks: ['role.titles_any'],
  },
  Greenhouse: {
    key: 'greenhouse',
    note: 'The job boards that companies run on Greenhouse.',
    search: {
      text: 'Nothing. A run reads the page of each company below.',
      summary: 'Company pages',
    },
    companies: companiesField('greenhouse.companies'),
    picks: [],
  },
  Lever: {
    key: 'lever',
    note: 'The job boards that companies run on Lever.',
    search: {
      text: 'Nothing. A run reads the page of each company below.',
      summary: 'Company pages',
    },
    companies: companiesField('lever.companies'),
    picks: [],
  },
  Ashby: {
    key: 'ashby',
    note: 'The job boards that companies run on Ashby.',
    search: {
      text: 'Nothing. A run reads the page of each company below.',
      summary: 'Company pages',
    },
    companies: companiesField('ashby.companies'),
    picks: [],
  },
} satisfies Record<BoardName, BoardSettings>;

const fieldsOf = ({ companies }: BoardSettings): readonly RuleField[] =>
  companies === undefined ? [] : [companies];

export const BOARDS: readonly Board[] = BOARD_NAMES.map((name) => {
  const settings = SETTINGS[name];
  return { name, ...settings, fields: fieldsOf(settings) };
});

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

const toBoardSection = (board: Board): RuleSection =>
  toRuleSection({
    id: board.key,
    title: board.name,
    note: board.note,
    fields: board.fields,
  });

export const BOARD_SECTIONS: readonly RuleSection[] = BOARDS.map(toBoardSection);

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

export const EDITABLE_SECTIONS: readonly RuleSection[] = [
  BOARD_SWITCH_SECTION,
  ...BOARD_SECTIONS,
  ...RULE_SECTIONS,
];

export const ruleSectionOf = (id: string): RuleSection | undefined =>
  EDITABLE_SECTIONS.find(({ id: sectionId }) => sectionId === id);

export const isBoardOn = (name: BoardName, disabledBoards: readonly string[]): boolean =>
  !disabledBoards.includes(name);
