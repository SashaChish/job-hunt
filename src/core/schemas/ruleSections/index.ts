import { z } from 'zod';
import { LANGUAGES } from '@/core/constants/languages';
import { LEVEL_LABELS, LEVELS } from '@/core/constants/levels';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';
import { REMOTE_REGIONS } from '@/core/constants/remoteRegions';
import { uniqueSpellings } from '@/core/utils/wordKey';

/**
 * The general sections of the search rules: what the shortlist looks for in a role, wherever the role was found. The
 * Role section says what to look for and is the only one that changes with the job search; the others say what suits
 * the owner. The words of each board, of each level and of each language are in script/vocab.py, so no field here asks
 * for one. The settings of one board are declared in src/core/schemas/boards/.
 */
export const SECTION_IDS = [
  'role',
  'location',
  'pay',
  'level',
  'languages',
  'cv',
  'freshness',
  'companies',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** A section's values keyed by field id. Zod checks them, so the type stays open. */
export type SectionValues = Record<string, unknown>;

/** How a field is edited: pills to type, words to search a board for, a text, a number, a checkbox, chips of a fixed set, rows of a token and a name. */
export type FieldKind =
  'stringList' | 'searchWords' | 'text' | 'number' | 'checkbox' | 'choiceList' | 'pairs';

/** One value a choiceList may hold, and how it is shown. */
export interface FieldOption {
  readonly value: string;
  readonly label: string;
}

export interface RuleField {
  /** The key of the section's values, and the path into the search rules: "location.hybrid_cities" or "nofluffjobs.categories". */
  readonly id: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly schema: z.ZodType;
  /** The values a choiceList may hold. */
  readonly options?: readonly FieldOption[];
}

/** "Start from a role family" on a section: a preset fills these fields of the draft. Nothing is saved until Save. */
export interface SectionStarter {
  readonly label: string;
  readonly note: string;
  readonly titlesAny: string;
  readonly titlesNone: string;
  readonly skillsCore: string;
  readonly skillsOther: string;
}

export interface RuleSection {
  /** The id of the section: that of a general section, or the key of a board. */
  readonly id: string;
  readonly title: string;
  readonly note: string;
  readonly fields: readonly RuleField[];
  /** Every field of the section, checked together. */
  readonly valuesSchema: z.ZodType<SectionValues>;
  readonly starter?: SectionStarter;
}

export interface SectionRule {
  readonly isValid: (values: SectionValues) => boolean;
  readonly message: string;
  readonly path: string;
}

export interface SectionOptions {
  readonly id: string;
  readonly title: string;
  readonly note: string;
  readonly fields: readonly RuleField[];
  readonly rule?: SectionRule;
  readonly starter?: SectionStarter;
}

const entry = z
  .string()
  .trim()
  .min(1, 'An entry cannot be empty.')
  .max(MAX_RULE_ENTRY_LENGTH, `An entry has at most ${MAX_RULE_ENTRY_LENGTH} characters.`);

/**
 * Entries are trimmed and empty ones dropped, so a row left empty in the form disappears on save. Two that are spelled
 * the same to the search are kept once, the first: it runs when a section is read and when it is saved.
 */
const trimmedEntries = () =>
  z
    .array(z.string(), {
      error: (issue) =>
        issue.input === undefined
          ? 'This setting has not been set.'
          : 'This setting is not a list.',
    })
    .transform((entries) =>
      uniqueSpellings(entries.map((text) => text.trim()).filter((text) => text !== '')),
    );

const entryList = trimmedEntries().pipe(z.array(entry));
const requiredEntryList = trimmedEntries().pipe(z.array(entry).min(1, 'Add at least one entry.'));

const wholeNumber = z
  .number({ error: 'Enter a whole number.' })
  .int('Enter a whole number.')
  .nonnegative('Enter 0 or more.');

/** One of the options of a field. A stored value the options no longer hold is refused, never read as another one. */
const oneOf = (options: readonly FieldOption[]) =>
  z.string().refine((value) => options.some(({ value: option }) => option === value), {
    error: 'Choose one of the listed values.',
  });

/** Several of the options of a field, in any order. */
export const someOf = (options: readonly FieldOption[]) =>
  z.array(oneOf(options), {
    error: (issue) =>
      issue.input === undefined ? 'This setting has not been set.' : 'This setting is not a list.',
  });

/** A list of a token and a name, as the companies of a career page are kept: { token: name }. */
const pairs = z.record(
  z.string().trim().min(1, 'Every company needs a token.'),
  z.string().trim().min(1, 'Every company needs a name.'),
);

const LEVEL_OPTIONS: readonly FieldOption[] = LEVELS.map((level) => ({
  value: level,
  label: LEVEL_LABELS[level],
}));
const LANGUAGE_OPTIONS: readonly FieldOption[] = LANGUAGES.map(({ code, label }) => ({
  value: code,
  label,
}));
const REGION_OPTIONS: readonly FieldOption[] = REMOTE_REGIONS.map(({ id, label }) => ({
  value: id,
  label,
}));

export const listField = (
  id: string,
  label: string,
  schema: z.ZodType = requiredEntryList,
): RuleField => ({ id, label, kind: 'stringList', schema });
export const textField = (id: string, label: string): RuleField => ({
  id,
  label,
  kind: 'text',
  schema: entry,
});
export const numberField = (
  id: string,
  label: string,
  schema: z.ZodType = wholeNumber,
): RuleField => ({ id, label, kind: 'number', schema });
export const checkboxField = (
  id: string,
  label: string,
  schema: z.ZodType = z.boolean(),
): RuleField => ({ id, label, kind: 'checkbox', schema });
export const choiceListField = (
  id: string,
  label: string,
  options: readonly FieldOption[],
  schema: z.ZodType = someOf(options),
): RuleField => ({ id, label, kind: 'choiceList', schema, options });
/** Words to search a board for. The words of the Role section are offered to pick. */
export const searchWordsField = (id: string, label: string): RuleField => ({
  id,
  label,
  kind: 'searchWords',
  schema: requiredEntryList,
});
export const pairsField = (id: string, label: string): RuleField => ({
  id,
  label,
  kind: 'pairs',
  schema: pairs,
});

/** What an editor of each kind shows when it holds nothing. A number is null, which the schema refuses until one is typed. */
const BLANK_VALUES: Readonly<Record<FieldKind, unknown>> = {
  stringList: [],
  searchWords: [],
  text: '',
  number: null,
  checkbox: false,
  choiceList: [],
  pairs: {},
};

/**
 * The values of a section of which nothing is stored: the default of a field whose schema has one, otherwise what its
 * editor shows when empty. They are not a default of a rule: the form shows them, and only Save stores them.
 */
export const blankValuesOf = ({ fields }: RuleSection): SectionValues =>
  Object.fromEntries(
    fields.map(({ id, kind, schema }): [string, unknown] => {
      const fallback = schema.safeParse(undefined);
      return [id, fallback.success ? fallback.data : BLANK_VALUES[kind]];
    }),
  );

export const toRuleSection = ({ fields, rule, ...section }: SectionOptions): RuleSection => {
  const shape = Object.fromEntries(
    fields.map((field): [string, z.ZodType] => [field.id, field.schema]),
  );
  const values = z.object(shape);
  return {
    ...section,
    fields,
    valuesSchema: rule
      ? values.refine(rule.isValid, { error: rule.message, path: [rule.path] })
      : values,
  };
};

/**
 * The general sections of the search rules the Settings page edits, in the order of the General tab. The page, the
 * store and the endpoint are built from this list and from the boards in src/core/schemas/boards/.
 */
export const RULE_SECTIONS: readonly RuleSection[] = [
  toRuleSection({
    id: 'role',
    title: 'Role',
    note: 'What to look for, wherever the role is found.',
    starter: {
      label: 'Start from a role family',
      note: 'It fills the four lists below. Nothing is saved until Save.',
      titlesAny: 'role.titles_any',
      titlesNone: 'role.titles_none',
      skillsCore: 'role.skills_core',
      skillsOther: 'role.skills_other',
    },
    fields: [
      listField('role.titles_any', 'A title must contain one of these'),
      listField('role.titles_none', 'A title must not contain any of these', entryList),
      listField('role.skills_core', 'Skills that make a role this kind of role', entryList),
      listField('role.skills_other', 'Skills that make it another kind of role', entryList),
    ],
  }),
  toRuleSection({
    id: 'location',
    title: 'Location',
    note: 'Where a role may be based.',
    fields: [
      choiceListField('location.remote_regions', 'Remote roles must be open in', REGION_OPTIONS),
      listField('location.remote_words', 'Other words that make a remote role eligible', entryList),
      listField('location.hybrid_cities', 'Cities accepted for a hybrid role', entryList),
      listField('location.onsite_cities', 'Cities accepted for an on-site role', entryList),
    ],
  }),
  toRuleSection({
    id: 'pay',
    title: 'Pay',
    note: 'The pay a listed role must offer.',
    fields: [
      numberField('pay.min_monthly', 'Minimum monthly pay (PLN)'),
      checkboxField('pay.keep_without_pay', 'Keep a role that states no pay'),
    ],
  }),
  toRuleSection({
    id: 'level',
    title: 'Level and experience',
    note: 'Which levels a role may have, and how many years it may ask for. A role that states no level passes.',
    fields: [
      choiceListField(
        'level.accepted',
        'Levels accepted',
        LEVEL_OPTIONS,
        someOf(LEVEL_OPTIONS).min(1, 'Tick at least one level.'),
      ),
      numberField(
        'level.max_years_asked',
        'Years of experience asked, at most; 0 switches the rule off',
      ),
    ],
  }),
  toRuleSection({
    id: 'languages',
    title: 'Languages',
    note: 'The languages you speak. A role that requires another one is dropped.',
    fields: [
      choiceListField(
        'languages.spoken',
        'Languages spoken',
        LANGUAGE_OPTIONS,
        someOf(LANGUAGE_OPTIONS).min(1, 'Tick at least one language.'),
      ),
    ],
  }),
  toRuleSection({
    id: 'cv',
    title: 'CV skills',
    note: 'Skills on the CV. The must-haves of a job page are counted against them.',
    fields: [listField('cv.skills', 'Skills on the CV', entryList)],
  }),
  toRuleSection({
    id: 'freshness',
    title: 'Freshness',
    note: 'How old a posting may be.',
    fields: [
      numberField(
        'freshness.max_days',
        'Ignore postings older than this many days; 0 switches the rule off',
      ),
    ],
  }),
  toRuleSection({
    id: 'companies',
    title: 'Companies',
    note: 'Companies whose roles are dropped.',
    fields: [listField('companies.excluded', 'Companies to skip', entryList)],
  }),
];

export const settingsChangeSchema = z.object({
  /** The id of a section the page edits: the boards' switch, a board, or a general section. */
  section: z.string().min(1),
  values: z.record(z.string(), z.unknown()),
  /** The section as the page last read or saved it. The save is refused when the stored section is no longer that. */
  expected: z.record(z.string(), z.unknown()),
});
export type SettingsChange = z.infer<typeof settingsChangeSchema>;
