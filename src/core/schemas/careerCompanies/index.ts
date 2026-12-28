import { z } from 'zod';
import { CAREER_BOARD_KEYS } from '@/core/constants/boards';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';

export const CAREER_COMPANY_STATES = ['proposed', 'followed', 'hidden'] as const;

export type CareerCompanyState = (typeof CAREER_COMPANY_STATES)[number];

export const careerBoardKeySchema = z.enum(CAREER_BOARD_KEYS, {
  error: 'This board does not read company pages.',
});

const careerTokenSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(MAX_RULE_ENTRY_LENGTH, `A token has at most ${MAX_RULE_ENTRY_LENGTH} characters.`)
  .regex(
    /^[a-z0-9][a-z0-9._-]*$/,
    'A token is the name of the company in the address of its page: letters, digits, dots, dashes and underscores.',
  );

const companyNameSchema = z
  .string()
  .trim()
  .min(1, 'Every company needs a name.')
  .max(MAX_RULE_ENTRY_LENGTH, `A name has at most ${MAX_RULE_ENTRY_LENGTH} characters.`);

export const careerCompanySchema = z.object({
  board: careerBoardKeySchema,
  token: z.string(),
  name: z.string(),
  state: z.enum(CAREER_COMPANY_STATES),
  foundVia: z.string().nullable(),
  foundAt: z.iso.datetime(),
  checkedAt: z.iso.datetime().nullable(),
  openRoles: z.number().int().nullable(),
  fittingRoles: z.number().int().nullable(),
  goneAt: z.iso.datetime().nullable(),
});

export type CareerCompany = z.infer<typeof careerCompanySchema>;

export const careerCompanyStateChangeSchema = z.object({
  board: careerBoardKeySchema,
  token: careerTokenSchema,
  state: z.enum(CAREER_COMPANY_STATES),
});

export type CareerCompanyStateChange = z.infer<typeof careerCompanyStateChangeSchema>;

export const careerCompanyAdditionSchema = z.object({
  board: careerBoardKeySchema,
  token: careerTokenSchema,
  name: companyNameSchema,
});

export type CareerCompanyAddition = z.infer<typeof careerCompanyAdditionSchema>;
