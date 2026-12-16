import { z } from 'zod';
import { BOARD_NAMES } from '@/core/constants/boards';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';
import { toNumber, toStringList } from '@/core/utils/fieldValues';

export const SECTION_IDS = ['boards', 'search-terms', 'location', 'salary', 'seniority', 'language', 'cv-match', 'freshness'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** A section's values keyed by field id. Zod checks them, so the type stays open. */
export type SectionValues = Record<string, unknown>;

export type FieldKind = 'stringList' | 'text' | 'number' | 'checkbox' | 'boards';

export interface RuleField {
  /** The key of the section's values, and the path into settings/config.json: "hybrid_cities" or "nofluffjobs.categories". */
  readonly id: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly schema: z.ZodType;
}

export interface RuleSection {
  readonly id: SectionId;
  readonly title: string;
  readonly note: string;
  readonly fields: readonly RuleField[];
  /** Every field of the section, checked together. */
  readonly valuesSchema: z.ZodType<SectionValues>;
}

const entry = z
  .string()
  .trim()
  .min(1, 'An entry cannot be empty.')
  .max(MAX_RULE_ENTRY_LENGTH, `An entry has at most ${MAX_RULE_ENTRY_LENGTH} characters.`);

/** Entries are trimmed and empty ones dropped, so a row left empty in the form disappears on save. */
const trimmedEntries = () =>
  z
    .array(z.string(), { error: (issue) => (issue.input === undefined ? 'This setting is missing from the file.' : 'This setting is not a list.') })
    .transform((entries) => entries.map((text) => text.trim()).filter((text) => text !== ''));

const entryList = trimmedEntries().pipe(z.array(entry));
const requiredEntryList = trimmedEntries().pipe(z.array(entry).min(1, 'Add at least one entry.'));

const wholeNumber = z
  .number({ error: 'Enter a whole number.' })
  .int('Enter a whole number.')
  .nonnegative('Enter 0 or more.');

const listField = (id: string, label: string, schema: z.ZodType = requiredEntryList): RuleField => ({ id, label, kind: 'stringList', schema });
const textField = (id: string, label: string): RuleField => ({ id, label, kind: 'text', schema: entry });
const numberField = (id: string, label: string, schema: z.ZodType = wholeNumber): RuleField => ({ id, label, kind: 'number', schema });
const checkboxField = (id: string, label: string, schema: z.ZodType = z.boolean()): RuleField => ({ id, label, kind: 'checkbox', schema });

interface SectionRule {
  readonly isValid: (values: SectionValues) => boolean;
  readonly message: string;
  readonly path: string;
}

interface SectionOptions {
  readonly id: SectionId;
  readonly title: string;
  readonly note: string;
  readonly fields: readonly RuleField[];
  readonly rule?: SectionRule;
}

const toRuleSection = ({ fields, rule, ...section }: SectionOptions): RuleSection => {
  const shape = Object.fromEntries(fields.map((field): [string, z.ZodType] => [field.id, field.schema]));
  const values = z.object(shape);
  return {
    ...section,
    fields,
    valuesSchema: rule ? values.refine(rule.isValid, { error: rule.message, path: [rule.path] }) : values,
  };
};

/**
 * The keys of settings/config.json the Settings page edits, in the order of the page. The page, the store and the
 * endpoint are all built from this list. A key the script reads with a fallback takes the script's own fallback as its
 * default, so a file that lacks the key still reads.
 */
export const RULE_SECTIONS: readonly RuleSection[] = [
  toRuleSection({
    id: 'boards',
    title: 'Boards',
    note: 'A board that is switched off is not read at the next run.',
    fields: [{ id: 'disabled_boards', label: 'Boards to read', kind: 'boards', schema: z.array(z.enum(BOARD_NAMES)).default([]) }],
    rule: {
      isValid: (values) => toStringList(values['disabled_boards']).length < BOARD_NAMES.length,
      message: 'Keep at least one board on.',
      path: 'disabled_boards',
    },
  }),
  toRuleSection({
    id: 'search-terms',
    title: 'Search terms',
    note: 'What each board is asked for, and which titles count.',
    fields: [
      listField('nofluffjobs.categories', 'No Fluff Jobs categories'),
      listField('justjoin.categories', 'JustJoin.it categories'),
      textField('solidjobs.category', 'SolidJobs category'),
      listField('bulldogjob.levels', 'Bulldogjob levels'),
      listField('pracuj.keywords', 'Pracuj.pl keywords'),
      listField('theprotocol.keywords', 'theprotocol.it keywords'),
      listField('luxoft.keywords', 'Luxoft keywords'),
      listField('required_title_words_any', 'A title must contain one of these words'),
      listField('excluded_title_words', 'A title must not contain any of these words', entryList),
    ],
  }),
  toRuleSection({
    id: 'location',
    title: 'Location',
    note: 'Where a role may be based.',
    fields: [listField('eligible_location_words', 'Location words that make a remote role eligible'), listField('hybrid_cities', 'Cities accepted for a hybrid role')],
  }),
  toRuleSection({
    id: 'salary',
    title: 'Salary',
    note: 'The pay a listed role must offer.',
    fields: [
      numberField('salary_min_monthly', 'Minimum monthly salary (PLN)'),
      checkboxField('mid_level_without_salary', 'Keep a mid-level role that states no salary', z.boolean().default(false)),
    ],
  }),
  toRuleSection({
    id: 'seniority',
    title: 'Seniority and experience',
    note: 'Which levels a role may have, and how many years it may ask for.',
    fields: [
      listField('seniorities', 'Board levels accepted'),
      listField('senior_title_words', 'Title words that mean senior'),
      listField('junior_title_words', 'Title words that mean junior'),
      numberField('required_years_min', 'Years of experience accepted, from'),
      numberField('required_years_max', 'Years of experience accepted, up to'),
    ],
    rule: {
      isValid: (values) => toNumber(values['required_years_min']) <= toNumber(values['required_years_max']),
      message: 'The maximum cannot be below the minimum.',
      path: 'required_years_max',
    },
  }),
  toRuleSection({
    id: 'language',
    title: 'Language',
    note: 'Which languages a role may require.',
    fields: [
      listField('accepted_languages', 'Language codes accepted as required, such as en or uk'),
      listField('other_language_names', 'Names of other languages that are not accepted', entryList),
      listField('other_language_title_stems', 'Title stems that name another language', entryList.default([])),
      checkboxField('reject_ads_in_polish', 'Reject an ad that is written in Polish', z.boolean().default(false)),
    ],
  }),
  toRuleSection({
    id: 'cv-match',
    title: 'CV match',
    note: 'How the must-haves of a job page are counted against the CV.',
    fields: [
      listField('cv_skills', 'Skills on the CV', entryList),
      listField('core_stack', 'Stack that makes a role a React-family role', entryList),
      listField('core_title_words', 'Title words that make it a frontend role', entryList),
      listField('stacks_not_on_cv', 'Stacks that make it another kind of role', entryList),
      listField('ignored_musts', 'Musts that are not counted', entryList),
    ],
  }),
  toRuleSection({
    id: 'freshness',
    title: 'Freshness',
    note: 'How old a posting may be.',
    fields: [numberField('max_posting_age_days', 'Ignore postings older than this many days; 0 switches the rule off', wholeNumber.default(0))],
  }),
];

export const settingsChangeSchema = z.object({
  section: z.enum(SECTION_IDS),
  values: z.record(z.string(), z.unknown()),
});
export type SettingsChange = z.infer<typeof settingsChangeSchema>;

const describeIssues = (error: z.ZodError): string[] =>
  error.issues.map((issue) => {
    const key = issue.path.map(String).join('.');
    return key === '' ? issue.message : `${key}: ${issue.message}`;
  });

/** The first problem of a checked section, as "key: message" for the reader. */
export const describeIssue = (error: z.ZodError): string => describeIssues(error)[0] ?? 'not in the expected shape';
