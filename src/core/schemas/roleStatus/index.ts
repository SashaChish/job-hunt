import { z } from 'zod';
import { STATUSES } from '@/core/constants/statuses';
import { MAX_NOTE_LENGTH, MAX_ROLE_KEY_LENGTH } from '@/core/constants/limits';

export const roleStatusSchema = z.object({
  status: z.enum(STATUSES).nullable(),
  note: z.string(),
  since: z.string().optional(),
  updated: z.string(),
});

export const roleStatusesSchema = z.record(z.string(), roleStatusSchema);

/** Accepts every key roleKey() makes, the + and # of C++ and C# included. */
const ROLE_KEY_PATTERN = /^[\p{L}\p{N} |\-_.+#]+$/u;

export const roleStatusChangeSchema = z
  .object({
    key: z.string().min(1).max(MAX_ROLE_KEY_LENGTH).regex(ROLE_KEY_PATTERN),
    status: z.enum(STATUSES).nullable().optional(),
    note: z.string().max(MAX_NOTE_LENGTH).optional(),
  })
  .refine(({ status, note }) => status !== undefined || note !== undefined, {
    message: 'A change names a status, a note or both.',
  });

export type RoleStatus = z.infer<typeof roleStatusSchema>;
export type RoleStatuses = Record<string, RoleStatus>;
export type RoleStatusChange = z.infer<typeof roleStatusChangeSchema>;
