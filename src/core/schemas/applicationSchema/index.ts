import { z } from 'zod';
import { STATUSES } from '@/core/constants/applicationStatuses';
import { MAX_NOTE_LENGTH, MAX_ROLE_KEY_LENGTH } from '@/core/constants/limits';

/** `since` is missing on entries written before statuses were dated; `updated` stands in for it. */
export const applicationSchema = z.object({
  status: z.enum(STATUSES),
  note: z.string(),
  since: z.string().optional(),
  updated: z.string(),
});

export const applicationsSchema = z.record(z.string(), applicationSchema);

/**
 * Letters, digits, spaces, the separators roleKey() puts between company, title words and level, and the + and # that
 * a title word such as C++ or C# keeps. roleExists() checks that the key belongs to a listed role.
 */
const ROLE_KEY_PATTERN = /^[\p{L}\p{N} |\-_.+#]+$/u;

export const statusChangeSchema = z.object({
  key: z.string().min(1).max(MAX_ROLE_KEY_LENGTH).regex(ROLE_KEY_PATTERN),
  status: z.enum(STATUSES).nullable(),
  note: z.string().max(MAX_NOTE_LENGTH).optional(),
});

export type Application = z.infer<typeof applicationSchema>;
export type Applications = Record<string, Application>;
export type StatusChange = z.infer<typeof statusChangeSchema>;
