import { z } from 'zod';

export const droppedRoleRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string(),
  reason: z.string(),
  url: z.string().nullable(),
  date: z.string(),
});

export const droppedSearchSchema = z.object({
  rows: z.array(droppedRoleRowSchema),
  totalCount: z.number().int(),
});

export type DroppedRoleRow = z.infer<typeof droppedRoleRowSchema>;
export type DroppedSearch = z.infer<typeof droppedSearchSchema>;
