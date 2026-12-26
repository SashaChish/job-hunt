import type { APIRoute } from 'astro';
import { refuseCrawl } from '@/server/crawl/crawlAccess';
import { jsonResponse, readJsonBody } from '@/server/http';
import { describeIssue } from '@/core/utils/errors';
import { MAX_CRAWL_REQUEST_LENGTH } from '@/core/constants/limits';
import { crawlStartRequestSchema } from '@/core/schemas/crawlSchema';
import { appDatabase } from '@/server/appDatabase';
import { startCrawl } from '@/server/db/crawls';
import { currentUserId } from '@/server/db/users';

/** Claims the run the dashboard opened for the script and says what it needs: the rules, the memory and the last exchange rates. */
export const POST: APIRoute = async ({ request }) => {
  const refused = refuseCrawl(request);
  if (refused !== null) return refused;

  const parsed = crawlStartRequestSchema.safeParse(
    await readJsonBody(request, MAX_CRAWL_REQUEST_LENGTH),
  );
  if (!parsed.success)
    return jsonResponse(
      { message: `The body does not say how a crawl starts (${describeIssue(parsed.error)}).` },
      400,
    );

  const started = await startCrawl(appDatabase(), currentUserId(), parsed.data, new Date());
  switch (started.kind) {
    case 'started':
      return jsonResponse(started.crawl);
    case 'unknown':
      return jsonResponse({ message: 'There is no such run for this account.' }, 404);
    case 'not leased':
      return jsonResponse({ message: 'This dashboard did not start this run.' }, 403);
    case 'claimed':
      return jsonResponse({ message: 'This run has started already.' }, 409);
    default: {
      const unhandled: never = started;
      throw new Error(`Unknown start of a crawl: ${JSON.stringify(unhandled)}`);
    }
  }
};
