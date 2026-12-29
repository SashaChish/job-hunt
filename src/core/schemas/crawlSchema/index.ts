import { z } from 'zod';
import { careerBoardKeySchema } from '@/core/schemas/careerCompanies';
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

const reportedMatchSchema = matchSchema.extend({
  links: matchSchema.shape.links.transform((links) => links.filter(([, url]) => isHttpUrl(url))),
});
const reportedRejectedSchema = rejectedSchema.extend({
  url: z
    .string()
    .nullable()
    .transform((url) => (isHttpUrl(url) ? url : null))
    .optional(),
});

const RUN_ID = z.number().int().positive();
const LEASE = z.string().min(1).max(100);

export const crawlStartRequestSchema = z.object({
  runId: RUN_ID,
  lease: LEASE,
  pid: z.number().int().positive(),
  day: z.iso.date(),
});
export type CrawlStartRequest = z.infer<typeof crawlStartRequestSchema>;

const careerPagesSchema = z.object({
  probed: z.array(z.string()),
  found: z.array(
    z.object({
      board: careerBoardKeySchema,
      token: z.string().min(1),
      company: z.string().min(1),
      seenOn: z.string().nullable(),
      openRoles: COUNT,
      fittingRoles: COUNT,
    }),
  ),
  checked: z.array(
    z.object({
      board: careerBoardKeySchema,
      token: z.string().min(1),
      openRoles: COUNT,
      fittingRoles: COUNT,
      isGone: z.boolean(),
    }),
  ),
});
export type CareerPages = z.infer<typeof careerPagesSchema>;

const reportSchema = z.object({
  checked: COUNT,
  otherTitles: COUNT,
  boards: z.array(boardSchema),
  unread: z.array(z.object({ board: z.string(), reason: z.string() })),
  matches: z.array(reportedMatchSchema),
  rejected: z.array(reportedRejectedSchema),
  postings: z.object({
    listed: z.array(z.string()),
    dismissed: z.record(z.string(), z.string()),
  }),
  reportedRoles: z.array(identitySchema),
  careerPages: careerPagesSchema.optional(),
});

const resultBase = {
  runId: RUN_ID,
  lease: LEASE,
  detail: z.string(),
  exchangeRates: z.record(z.string(), z.number()).optional(),
};

export const crawlResultRequestSchema = z.discriminatedUnion('outcome', [
  z.object({ ...resultBase, outcome: z.literal('ok'), report: reportSchema }),
  z.object({ ...resultBase, outcome: z.literal('failed') }),
  z.object({ ...resultBase, outcome: z.literal('interrupted'), slept: z.boolean().optional() }),
]);
export type CrawlResultRequest = z.infer<typeof crawlResultRequestSchema>;
export type CrawlReport = z.infer<typeof reportSchema>;

const careerPoolSchema = z.object({
  candidates: z.array(z.object({ company: z.string(), seenOn: z.string() })),
  recheck: z.array(z.object({ board: careerBoardKeySchema, token: z.string() })),
});
export type CareerPool = z.infer<typeof careerPoolSchema>;

export const crawlStartResponseSchema = z.object({
  runId: z.number().int().positive(),
  rules: z.record(z.string(), z.unknown()),
  memory: z.object({
    postings: z.array(z.string()),
    identities: z.array(identitySchema.extend({ date: z.iso.date() })),
    dismissed: z.array(z.string()),
    rejudged: z.array(z.string()),
  }),
  exchangeRates: z.record(z.string(), z.number()),
  isFirstRun: z.boolean(),
  careerPool: careerPoolSchema,
});
export type CrawlStartResponse = z.infer<typeof crawlStartResponseSchema>;
