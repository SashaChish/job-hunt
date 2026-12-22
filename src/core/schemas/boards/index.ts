import { z } from 'zod';
import { BOARD_NAMES, type BoardName } from '@/core/constants/boards';
import {
  RULE_SECTIONS,
  choiceListField,
  listField,
  pairsField,
  selectField,
  someOf,
  toRuleSection,
  type FieldOption,
  type RuleField,
  type RuleSection,
  type SectionRule,
} from '@/core/schemas/ruleSections';
import { toStringList } from '@/core/utils/fieldValues';
import { JUSTJOIN_CATEGORIES, NOFLUFFJOBS_CATEGORIES, SOLIDJOBS_CATEGORIES } from './options';

/** The categories to ask a board for: at least one, since a board asked for nothing returns nothing. */
const categoriesField = (id: string, options: readonly FieldOption[]) =>
  choiceListField(id, 'Categories', options, someOf(options).min(1, 'Tick at least one category.'));

/**
 * What a board declares of its own. Every board has the same base, and a board that needs more adds it on its line:
 * a field, a note or a rule across its fields. A new kind of control is one FieldKind and one case in RuleFieldInput.
 */
export interface BoardSettings {
  /** The id of the board on the page: of its section and of its address. It is also the key of its row of the search rules. */
  readonly key: string;
  /** What a run asks of the board, as fields under its key of the search rules. Empty for a board that has nothing to set. */
  readonly fields: readonly RuleField[];
  /** The note above the fields, when "What a run asks of <board>." does not fit this board. */
  readonly note?: string;
  /** A rule across the fields of the board. */
  readonly rule?: SectionRule;
}

/** A board find_jobs.py can read, and what the Settings page may change for it. */
export interface Board extends BoardSettings {
  /** The name of the board in SOURCES and in disabled_boards. */
  readonly name: BoardName;
}

/**
 * One line per board, keyed by its name. A board added to BOARD_NAMES without its line here does not compile. The order
 * of the page is that of BOARD_NAMES, which is the order of SOURCES in script/sources.py.
 *
 * The address and the page limits of a board are constants of script/sources.py; its row holds only what the owner
 * sets, and the script reads a board that has nothing to set without a row.
 */
const SETTINGS = {
  'No Fluff Jobs': {
    key: 'nofluffjobs',
    note: 'What a run asks of No Fluff Jobs. The board is also asked for the levels accepted, in its own words.',
    fields: [categoriesField('nofluffjobs.categories', NOFLUFFJOBS_CATEGORIES)],
  },
  'JustJoin.it': {
    key: 'justjoin',
    note: 'What a run asks of JustJoin.it. Its categories are technologies: javascript also covers the frontend and Node.js roles.',
    fields: [categoriesField('justjoin.categories', JUSTJOIN_CATEGORIES)],
  },
  OnlyFrontendJobs: {
    key: 'onlyfrontendjobs',
    note: 'A feed of frontend roles only. For another role it finds nothing.',
    fields: [],
  },
  SolidJobs: {
    key: 'solidjobs',
    note: 'What a run asks of solid.jobs: a kind of role. The skills rule of the Role section drops what does not fit.',
    fields: [selectField('solidjobs.category', 'Category', SOLIDJOBS_CATEGORIES)],
  },
  Bulldogjob: {
    key: 'bulldogjob',
    note: 'A run asks Bulldogjob for the levels accepted, and nothing else.',
    fields: [],
  },
  'Pracuj.pl': { key: 'pracuj', fields: [listField('pracuj.keywords', 'Keywords')] },
  'theprotocol.it': { key: 'theprotocol', fields: [listField('theprotocol.keywords', 'Keywords')] },
  Luxoft: { key: 'luxoft', fields: [listField('luxoft.keywords', 'Keywords')] },
  Greenhouse: {
    key: 'greenhouse',
    fields: [pairsField('greenhouse.companies', 'Companies to read')],
  },
  Lever: { key: 'lever', fields: [pairsField('lever.companies', 'Companies to read')] },
  Ashby: { key: 'ashby', fields: [pairsField('ashby.companies', 'Companies to read')] },
} satisfies Record<BoardName, BoardSettings>;

export const BOARDS: readonly Board[] = BOARD_NAMES.map((name) => ({ name, ...SETTINGS[name] }));

export const boardOf = (key: string): Board | undefined =>
  BOARDS.find(({ key: boardKey }) => boardKey === key);

const toBoardSection = (board: Board): RuleSection =>
  toRuleSection({
    id: board.key,
    title: board.name,
    note: board.note ?? `What a run asks of ${board.name}.`,
    fields: board.fields,
    rule: board.rule,
  });

/** The settings of every board as one section each, so the form, the endpoint and the store read a board as they read a general section. */
export const BOARD_SECTIONS: readonly RuleSection[] = BOARDS.map(toBoardSection);

/**
 * The one section about boards that is not a board's own: which boards are switched off. The list of the Boards tab
 * saves it as soon as a switch changes.
 */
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

/** Every section the Settings page edits: the boards' switch, each board, then the general sections. */
export const EDITABLE_SECTIONS: readonly RuleSection[] = [
  BOARD_SWITCH_SECTION,
  ...BOARD_SECTIONS,
  ...RULE_SECTIONS,
];

/** The section of the search rules with this id. Undefined for an id the page does not edit. */
export const ruleSectionOf = (id: string): RuleSection | undefined =>
  EDITABLE_SECTIONS.find(({ id: sectionId }) => sectionId === id);

export const isBoardOn = (name: BoardName, disabledBoards: readonly string[]): boolean =>
  !disabledBoards.includes(name);
