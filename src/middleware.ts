import type { APIContext, MiddlewareNext } from 'astro';
import { jsonResponse } from '@/server/http';
import { describeUnavailableDatabase } from '@/server/db/database';
import { noteServerOrigin } from '@/server/crawl/serverOrigin';

const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8' };

/** A page on its own, without the frame of the dashboard: the database it is built from cannot be used. */
const noticePage = (message: string): string => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>The dashboard cannot reach its database</title>
  </head>
  <body style="font-family: system-ui, sans-serif; max-width: 40rem; margin: 15vh auto; padding: 0 1.5rem; line-height: 1.5">
    <h1>The dashboard cannot reach its database</h1>
    <p>${message}</p>
  </body>
</html>
`;

const asksForPage = (request: Request): boolean =>
  request.headers.get('accept')?.includes('text/html') ?? false;

const isRenderedWhileSent = (response: Response): boolean =>
  response.body !== null && response.headers.get('content-type')?.includes('text/html') === true;

/**
 * A page is rendered while its answer is already on its way, so an error inside a screen would come after the
 * status line and could only end in a broken page. Rendering it to its end here keeps the chance to answer.
 */
const renderedToTheEnd = async (response: Response): Promise<Response> => {
  if (!isRenderedWhileSent(response)) return response;
  return new Response(await response.text(), response);
};

/**
 * Answers a request whose database cannot be used with one sentence that names the command that helps, instead of
 * a broken page: a page for a browser, JSON for a call from the dashboard. Any other error is left to Astro. Notes the
 * address the request came to, which is where a scheduled run reports back.
 */
export const onRequest = async (
  { request }: Pick<APIContext, 'request'>,
  next: MiddlewareNext,
): Promise<Response> => {
  noteServerOrigin(new URL(request.url).origin);
  try {
    return await renderedToTheEnd(await next());
  } catch (error) {
    const message = describeUnavailableDatabase(error);
    if (message === null) throw error;
    return asksForPage(request)
      ? new Response(noticePage(message), { status: 503, headers: HTML_HEADERS })
      : jsonResponse({ message }, 503);
  }
};
