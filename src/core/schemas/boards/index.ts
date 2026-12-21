import { z } from 'zod';
import { BOARD_NAMES, type BoardName } from '@/core/constants/boards';
import {
  RULE_SECTIONS,
  listField,
  textField,
  toRuleSection,
  type RuleField,
  type RuleSection,
  type SectionRule,
} from '@/core/schemas/ruleSections';
import { toStringList } from '@/core/utils/fieldValues';

/**
 * What a board declares of its own. Every board has the same base, and a board that needs more adds it on its line:
 * a field, a note or a rule across its fields. A new kind of control is one FieldKind and one case in RuleFieldInput.
 */
export interface BoardSettings {
  /** The id of the board on the page: of its section and of its address. For most boards it is also the key of its settings in the search rules. */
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
 */
const SETTINGS = {
  'No Fluff Jobs': {
    key: 'nofluffjobs',
    fields: [listField('nofluffjobs.categories', 'Categories')],
  },
  'JustJoin.it': { key: 'justjoin', fields: [listField('justjoin.categories', 'Categories')] },
  OnlyFrontendJobs: { key: 'onlyfrontendjobs', fields: [] },
  SolidJobs: { key: 'solidjobs', fields: [textField('solidjobs.category', 'Category')] },
  Bulldogjob: { key: 'bulldogjob', fields: [listField('bulldogjob.levels', 'Levels')] },
  'Pracuj.pl': { key: 'pracuj', fields: [listField('pracuj.keywords', 'Keywords')] },
  'theprotocol.it': { key: 'theprotocol', fields: [listField('theprotocol.keywords', 'Keywords')] },
  Luxoft: { key: 'luxoft', fields: [listField('luxoft.keywords', 'Keywords')] },
  Greenhouse: { key: 'greenhouse', fields: [] },
  Lever: { key: 'lever', fields: [] },
  Ashby: { key: 'ashby', fields: [] },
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
