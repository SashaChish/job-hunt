import { z } from 'zod';
import { STATUSES } from '@/core/constants/applicationStatuses';
import { MAX_NOTE_LENGTH, MAX_ROLE_KEY_LENGTH } from '@/core/constants/limits';

/**
 * The status and the note of one role. A role whose status was cleared keeps its note with a null status. `since` is
 * when the status was set: missing while there is no status, and on entries written before statuses were dated, where
 * `updated` stands in for it.
 */
export const applicationSchema = z.object({
  status: z.enum(STATUSES).nullable(),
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

/** A change of one role: a status left out stays as it is and null clears it; a note left out stays as it is. */
export const statusChangeSchema = z
  .object({
    key: z.string().min(1).max(MAX_ROLE_KEY_LENGTH).regex(ROLE_KEY_PATTERN),
    status: z.enum(STATUSES).nullable().optional(),
    note: z.string().max(MAX_NOTE_LENGTH).optional(),
  })
  .refine(({ status, note }) => status !== undefined || note !== undefined, {
    message: 'A change names a status, a note or both.',
  });

export type Application = z.infer<typeof applicationSchema>;
export type Applications = Record<string, Application>;
export type StatusChange = z.infer<typeof statusChangeSchema>;
