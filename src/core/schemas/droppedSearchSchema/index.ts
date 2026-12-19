import { z } from 'zod';

/** One filtered-out role as the search shows it: the day it was dropped, and why. */
export const droppedRoleRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string(),
  reason: z.string(),
  url: z.string().nullable(),
  date: z.string(),
});

/** The answer of GET /api/search/dropped: the matches that are shown, newest first, and the count of every match. */
export const droppedSearchSchema = z.object({
  rows: z.array(droppedRoleRowSchema),
  totalCount: z.number().int(),
});

export type DroppedRoleRow = z.infer<typeof droppedRoleRowSchema>;
export type DroppedSearch = z.infer<typeof droppedSearchSchema>;
