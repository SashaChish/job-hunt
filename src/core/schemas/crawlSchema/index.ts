import { z } from 'zod';
import { matchSchema, rejectedSchema } from '@/core/schemas/daySchema';
import { isHttpUrl } from '@/core/utils/httpUrl';

const COUNT = z.number().int().nonnegative();

const boardSchema = z.object({
  name: z.string(),
  listings: COUNT,
  fresh: COUNT,
  notes: z.array(z.string()),
});
const identitySchema = z.object({
  company: z.string(),
  tokens: z.array(z.string()),
  levels: z.array(z.string()),
});

/** A listed role as the script reports it. A link that is not a web address is dropped, so a page never opens it. */
const reportedMatchSchema = matchSchema.extend({
  links: matchSchema.shape.links.transform((links) => links.filter(([, url]) => isHttpUrl(url))),
});
/** A filtered-out role as the script reports it. An address that is not of the web is not kept. */
const reportedRejectedSchema = rejectedSchema.extend({
  url: z
    .string()
    .nullable()
    .transform((url) => (isHttpUrl(url) ? url : null))
    .optional(),
});

/** What the script sends when it starts: its pid, so the dashboard can tell its process, and the day of its run. */
export const crawlStartRequestSchema = z.object({
  pid: z.number().int().positive(),
  day: z.iso.date(),
});
export type CrawlStartRequest = z.infer<typeof crawlStartRequestSchema>;

/** What the script sends when it is done. A run that stopped before it found anything sends only how it ended. */
export const crawlResultRequestSchema = z.object({
  runId: z.number().int().positive(),
  outcome: z.enum(['ok', 'failed', 'interrupted']),
  detail: z.string(),
  /** Today's rates the script fetched; left out when the bank's feed could not be read. */
  exchangeRates: z.record(z.string(), z.number()).optional(),
  report: z
    .object({
      checked: COUNT,
      otherTitles: COUNT,
      boards: z.array(boardSchema),
      unread: z.array(z.object({ board: z.string(), reason: z.string() })),
      matches: z.array(reportedMatchSchema),
      rejected: z.array(reportedRejectedSchema),
      /** The postings judged in this run. */
      postings: z.object({
        listed: z.array(z.string()),
        dismissed: z.record(z.string(), z.string()),
      }),
      reportedRoles: z.array(identitySchema),
    })
    .optional(),
});
export type CrawlResultRequest = z.infer<typeof crawlResultRequestSchema>;

/** What a run gets from the dashboard when it starts. */
export const crawlStartResponseSchema = z.object({
  runId: z.number().int().positive(),
  /** Every rule, in the shape the script reads. */
  rules: z.record(z.string(), z.unknown()),
  memory: z.object({
    /** The ids of the postings that were listed. */
    postings: z.array(z.string()),
    /** The roles reported before, each with the day it was reported on. */
    identities: z.array(identitySchema.extend({ date: z.iso.date() })),
    /** The ids of the postings judged not worth listing since the rules last changed. The script never reads their reasons. */
    dismissed: z.array(z.string()),
    /** The ids of the postings judged not worth listing before the rules last changed. The run judges them again. */
    rejudged: z.array(z.string()),
  }),
  /** The last rates the script fetched; empty before the first time. */
  exchangeRates: z.record(z.string(), z.number()),
  /** True when nothing was judged before: the first run lists every open match. */
  isFirstRun: z.boolean(),
});
export type CrawlStartResponse = z.infer<typeof crawlStartResponseSchema>;
