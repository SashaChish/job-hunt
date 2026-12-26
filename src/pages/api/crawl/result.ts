import type { APIRoute } from 'astro';
import { refuseCrawl } from '@/server/crawl/crawlAccess';
import { jsonResponse, readJsonBody } from '@/server/http';
import { describeIssue } from '@/core/utils/errors';
import { MAX_CRAWL_REQUEST_LENGTH } from '@/core/constants/limits';
import { crawlResultRequestSchema } from '@/core/schemas/crawlSchema';
import { appDatabase } from '@/server/appDatabase';
import { finishCrawl } from '@/server/db/crawls';
import { currentUserId } from '@/server/db/users';

/** Stores how a run ended and what it found, in one transaction. */
export const POST: APIRoute = async ({ request }) => {
  const refused = refuseCrawl(request);
  if (refused !== null) return refused;

  const parsed = crawlResultRequestSchema.safeParse(
    await readJsonBody(request, MAX_CRAWL_REQUEST_LENGTH),
  );
  if (!parsed.success)
    return jsonResponse(
      { message: `The body does not say how a crawl ended (${describeIssue(parsed.error)}).` },
      400,
    );

  const finished = await finishCrawl(appDatabase(), currentUserId(), parsed.data, new Date());
  switch (finished) {
    case 'stored':
      return jsonResponse({ stored: true });
    case 'unknown':
      return jsonResponse({ message: 'There is no such run for this account.' }, 404);
    case 'not leased':
      return jsonResponse({ message: 'This dashboard did not start this run.' }, 403);
    case 'closed':
      return jsonResponse({ message: 'This run was closed already.' }, 409);
    default: {
      const unhandled: never = finished;
      throw new Error(`Unknown end of a crawl: ${String(unhandled)}`);
    }
  }
};
