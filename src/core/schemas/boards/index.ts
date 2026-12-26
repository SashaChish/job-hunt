import { z } from 'zod';
import { BOARD_NAMES, type BoardName } from '@/core/constants/boards';
import { ROUTES } from '@/core/constants/routes';
import {
  RULE_SECTIONS,
  choiceListField,
  pairsField,
  searchWordsField,
  someOf,
  toRuleSection,
  type FieldOption,
  type RuleField,
  type RuleSection,
} from '@/core/schemas/ruleSections';
import { toStringList } from '@/core/utils/fieldValues';
import { JUSTJOIN_CATEGORIES, NOFLUFFJOBS_CATEGORIES, SOLIDJOBS_CATEGORIES } from './options';

const SEARCH_LABEL = 'Search for';
const COMPANIES_LABEL = 'Companies to read';

/** At least one category: a board asked for nothing returns nothing. */
const categoriesField = (id: string, options: readonly FieldOption[]): RuleField =>
  choiceListField(id, SEARCH_LABEL, options, someOf(options).min(1, 'Tick at least one category.'));

const companiesField = (id: string): RuleField => pairsField(id, COMPANIES_LABEL);

/**
 * Every board declares one of the three, so the card of every board starts the same way: with
 * "Search for".
 */
export type BoardSearch =
  | { readonly kind: 'categories'; readonly field: RuleField }
  /** The board takes free words: pills to type, with the words of the Role section offered to pick. */
  | { readonly kind: 'words'; readonly field: RuleField }
  /** The board cannot be asked for anything. `text` says what a run reads instead and `summary` is the line of the list. */
  | { readonly kind: 'none'; readonly text: string; readonly summary: string };

export type GeneralFieldId = (typeof RULE_SECTIONS)[number]['fields'][number]['id'];

export interface BoardSettings {
  /** It is also the key of its row of the search rules. */
  readonly key: string;
  readonly note: string;
  readonly search: BoardSearch;
  readonly companies?: RuleField;
  readonly alsoAsked: readonly GeneralFieldId[];
}

export interface Board extends BoardSettings {
  /** The name of the board in SOURCES and in disabled_boards. */
  readonly name: BoardName;
  readonly fields: readonly RuleField[];
}

const SETTINGS = {
  'No Fluff Jobs': {
    key: 'nofluffjobs',
    note: 'A Polish board that states the pay in every ad. It is asked for its own categories.',
    search: {
      kind: 'categories',
      field: categoriesField('nofluffjobs.categories', NOFLUFFJOBS_CATEGORIES),
    },
    alsoAsked: ['level.accepted', 'location.hybrid_cities'],
  },
  'JustJoin.it': {
    key: 'justjoin',
    note: 'A Polish board. Its categories are technologies: javascript also covers the frontend and the Node.js roles.',
    search: {
      kind: 'categories',
      field: categoriesField('justjoin.categories', JUSTJOIN_CATEGORIES),
    },
    alsoAsked: [],
  },
  OnlyFrontendJobs: {
    key: 'onlyfrontendjobs',
    note: 'A feed of frontend roles only. For another role it finds nothing, so switch it off.',
    search: {
      kind: 'none',
      text: 'Nothing. The feed cannot be asked for anything.',
      summary: 'Frontend feed',
    },
    alsoAsked: [],
  },
  SolidJobs: {
    key: 'solidjobs',
    note: 'A Polish board whose listing holds the whole ad. It is asked for a kind of role; the skills rule of the Role section drops what does not fit.',
    search: {
      kind: 'categories',
      field: categoriesField('solidjobs.categories', SOLIDJOBS_CATEGORIES),
    },
    alsoAsked: [],
  },
  Bulldogjob: {
    key: 'bulldogjob',
    note: 'A Polish board without a search of its own.',
    search: {
      kind: 'none',
      text: 'Nothing. A run reads every role at the levels accepted, and the rules choose.',
      summary: 'Levels only',
    },
    alsoAsked: ['level.accepted', 'location.hybrid_cities'],
  },
  'Pracuj.pl': {
    key: 'pracuj',
    note: 'The largest Polish board. It is asked for free words.',
    search: { kind: 'words', field: searchWordsField('pracuj.keywords', SEARCH_LABEL) },
    alsoAsked: [],
  },
  'theprotocol.it': {
    key: 'theprotocol',
    note: 'A Polish board for IT. It is asked for free words.',
    search: { kind: 'words', field: searchWordsField('theprotocol.keywords', SEARCH_LABEL) },
    alsoAsked: [],
  },
  Luxoft: {
    key: 'luxoft',
    note: 'The career page of one company. It is asked for free words.',
    search: { kind: 'words', field: searchWordsField('luxoft.keywords', SEARCH_LABEL) },
    alsoAsked: [],
  },
  Greenhouse: {
    key: 'greenhouse',
    note: 'The job boards that companies run on Greenhouse.',
    search: {
      kind: 'none',
      text: 'Nothing. A run reads the page of each company below.',
      summary: 'Company pages',
    },
    companies: companiesField('greenhouse.companies'),
    alsoAsked: [],
  },
  Lever: {
    key: 'lever',
    note: 'The job boards that companies run on Lever.',
    search: {
      kind: 'none',
      text: 'Nothing. A run reads the page of each company below.',
      summary: 'Company pages',
    },
    companies: companiesField('lever.companies'),
    alsoAsked: [],
  },
  Ashby: {
    key: 'ashby',
    note: 'The job boards that companies run on Ashby.',
    search: {
      kind: 'none',
      text: 'Nothing. A run reads the page of each company below.',
      summary: 'Company pages',
    },
    companies: companiesField('ashby.companies'),
    alsoAsked: [],
  },
} satisfies Record<BoardName, BoardSettings>;

const fieldsOf = ({ search, companies }: BoardSettings): readonly RuleField[] => [
  ...(search.kind === 'none' ? [] : [search.field]),
  ...(companies === undefined ? [] : [companies]),
];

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
