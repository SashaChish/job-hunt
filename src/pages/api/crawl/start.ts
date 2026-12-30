import type { APIRoute } from 'astro';
import { refuseCrawl } from '@/server/crawl/crawlAccess';
import { jsonResponse, messageResponse, parseJsonBody } from '@/server/http';
import { describeIssue } from '@/core/utils/errors';
import { MAX_CRAWL_REQUEST_LENGTH } from '@/core/constants/limits';
import { crawlStartRequestSchema } from '@/core/schemas/crawlSchema';
import { appDatabase } from '@/server/appDatabase';
import { startCrawl } from '@/server/db/crawls';
import { currentUserId } from '@/server/db/users';

export const POST: APIRoute = async ({ request }) => {
  const refused = refuseCrawl(request);
  if (refused !== null) return refused;

  const parsed = await parseJsonBody(request, crawlStartRequestSchema, MAX_CRAWL_REQUEST_LENGTH);
  if (!parsed.success)
    return messageResponse(
      `The body does not say how a crawl starts (${describeIssue(parsed.error)}).`,
      400,
    );

  const started = await startCrawl(appDatabase(), currentUserId(), parsed.data, new Date());
  switch (started.kind) {
    case 'started':
      return jsonResponse(started.crawl);
    case 'unknown':
      return messageResponse('There is no such run for this account.', 404);
    case 'not leased':
      return messageResponse('This dashboard did not start this run.', 403);
    case 'claimed':
      return messageResponse('This run has started already.', 409);
    default: {
      const unhandled: never = started;
      throw new Error(`Unknown start of a crawl: ${JSON.stringify(unhandled)}`);
    }
  }
};
