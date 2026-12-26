import { z } from 'zod';

const identitySchema = z.object({
  company: z.string(),
  tokens: z.array(z.string()),
  levels: z.array(z.string()),
});

/** A listed role as find_jobs.py stores it: what is shown, and what tells it apart from other roles. */
export const matchSchema = z.object({
  source: z.string(),
  title: z.string(),
  company: z.string(),
  work_mode: z.string().nullable(),
  cities: z.array(z.string()),
  contracts: z.array(z.string()),
  matched: z.array(z.string()),
  missing: z.array(z.string()),
  notes: z.array(z.string()),
  salary_from: z.number().nullable(),
  is_polish: z.boolean(),
  seniorities: z.array(z.string()),
  posted_on: z.string().nullable(),
  links: z.array(z.tuple([z.string(), z.string()])),
  identity: identitySchema,
});

/** The URL was not stored for filtered-out roles before the evening of 2026-12-15, nor the rule that dropped a role before the search rules became role-agnostic. */
export const rejectedSchema = z.object({
  source: z.string(),
  title: z.string(),
  company: z.string(),
  contracts: z.array(z.string()),
  reason: z.string(),
  url: z.string().nullable().optional(),
  /** The rule that dropped the role: title, level, location, pay, language, skills, experience, company, age, closed, duplicate. */
  stage: z.string().optional(),
});

const boardSchema = z.object({
  name: z.string(),
  listings: z.number(),
  fresh: z.number().default(0),
  notes: z.array(z.string()),
});

/** A board that could not be read in one run, and why. */
const unreadBoardSchema = z.object({ board: z.string(), reason: z.string() });

export const daySchema = z.object({
  date: z.iso.date(),
  first_run: z.boolean(),
  matches: z.array(matchSchema),
  rejected: z.array(rejectedSchema),
  other_titles: z.number(),
  checked: z.number(),
  boards: z.array(boardSchema),
  warnings: z.array(z.string()),
  unread: z.array(unreadBoardSchema),
  updated: z.string(),
});

/** A day without its filtered-out roles: what the pages that list roles and count days read. */
export const dayHeadSchema = daySchema.omit({ rejected: true });

export type Day = z.infer<typeof daySchema>;
export type DayHead = z.infer<typeof dayHeadSchema>;
export type Match = z.infer<typeof matchSchema>;
export type Rejected = z.infer<typeof rejectedSchema>;
export type Identity = z.infer<typeof identitySchema>;
export type Board = z.infer<typeof boardSchema>;
