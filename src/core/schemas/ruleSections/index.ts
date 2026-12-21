import { z } from 'zod';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';
import { toNumber } from '@/core/utils/fieldValues';

/**
 * The general sections of the search rules: what the shortlist looks for in a role, wherever the role was found. The
 * settings of one board are declared in src/core/schemas/boards/. Each section is one form of the General tab.
 */
export const SECTION_IDS = [
  'titles',
  'location',
  'salary',
  'seniority',
  'language',
  'cv-match',
  'freshness',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/** A section's values keyed by field id. Zod checks them, so the type stays open. */
export type SectionValues = Record<string, unknown>;

export type FieldKind = 'stringList' | 'text' | 'number' | 'checkbox';

export interface RuleField {
  /** The key of the section's values, and the path into the search rules: "hybrid_cities" or "nofluffjobs.categories". */
  readonly id: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly schema: z.ZodType;
}

export interface RuleSection {
  /** The id of the section: that of a general section, or the key of a board. */
  readonly id: string;
  readonly title: string;
  readonly note: string;
  readonly fields: readonly RuleField[];
  /** Every field of the section, checked together. */
  readonly valuesSchema: z.ZodType<SectionValues>;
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
}

const entry = z
  .string()
  .trim()
  .min(1, 'An entry cannot be empty.')
  .max(MAX_RULE_ENTRY_LENGTH, `An entry has at most ${MAX_RULE_ENTRY_LENGTH} characters.`);

/** Entries are trimmed and empty ones dropped, so a row left empty in the form disappears on save. */
const trimmedEntries = () =>
  z
    .array(z.string(), {
      error: (issue) =>
        issue.input === undefined
          ? 'This setting has not been set.'
          : 'This setting is not a list.',
    })
    .transform((entries) => entries.map((text) => text.trim()).filter((text) => text !== ''));

const entryList = trimmedEntries().pipe(z.array(entry));
const requiredEntryList = trimmedEntries().pipe(z.array(entry).min(1, 'Add at least one entry.'));

const wholeNumber = z
  .number({ error: 'Enter a whole number.' })
  .int('Enter a whole number.')
  .nonnegative('Enter 0 or more.');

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
 * The general sections of the search rules the Settings page edits, in the order of the General tab. The page, the store
 * and the endpoint are built from this list and from the boards in src/core/schemas/boards/. A key the script reads with
 * a fallback takes the script's own fallback as its default, so rules that lack the key still read.
 */
export const RULE_SECTIONS: readonly RuleSection[] = [
  toRuleSection({
    id: 'titles',
    title: 'Titles',
    note: 'Which job titles count.',
    fields: [
      listField('required_title_words_any', 'A title must contain one of these words'),
      listField('excluded_title_words', 'A title must not contain any of these words', entryList),
    ],
  }),
  toRuleSection({
    id: 'location',
    title: 'Location',
    note: 'Where a role may be based.',
    fields: [
      listField('eligible_location_words', 'Location words that make a remote role eligible'),
      listField('hybrid_cities', 'Cities accepted for a hybrid role'),
    ],
  }),
  toRuleSection({
    id: 'salary',
    title: 'Salary',
    note: 'The pay a listed role must offer.',
    fields: [
      numberField('salary_min_monthly', 'Minimum monthly salary (PLN)'),
      checkboxField(
        'mid_level_without_salary',
        'Keep a mid-level role that states no salary',
        z.boolean().default(false),
      ),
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
      isValid: (values) =>
        toNumber(values['required_years_min']) <= toNumber(values['required_years_max']),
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
      listField(
        'other_language_names',
        'Names of other languages that are not accepted',
        entryList,
      ),
      listField(
        'other_language_title_stems',
        'Title stems that name another language',
        entryList.default([]),
      ),
      checkboxField(
        'reject_ads_in_polish',
        'Reject an ad that is written in Polish',
        z.boolean().default(false),
      ),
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
    fields: [
      numberField(
        'max_posting_age_days',
        'Ignore postings older than this many days; 0 switches the rule off',
        wholeNumber.default(0),
      ),
    ],
  }),
];

export const settingsChangeSchema = z.object({
  /** The id of a section the page edits: the boards' switch, a board, or a general section. */
  section: z.string().min(1),
  values: z.record(z.string(), z.unknown()),
});
export type SettingsChange = z.infer<typeof settingsChangeSchema>;
