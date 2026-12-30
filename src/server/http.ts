import type { z } from 'zod';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

export const messageResponse = (message: string, status: number): Response =>
  jsonResponse({ message }, status);

export const serverErrorResponse = (): Response => new Response(null, { status: 500 });

const readJsonBody = async (request: Request, maxLength: number): Promise<unknown> => {
  const text = await request.text();
  if (text.length > maxLength) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const parseJsonBody = async <Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
  maxLength: number,
): Promise<z.ZodSafeParseResult<z.output<Schema>>> =>
  schema.safeParse(await readJsonBody(request, maxLength));

const LOCAL_HOST_NAMES: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

export const isLocalHost = (host: string | null): boolean => {
  if (host === null || !URL.canParse(`http://${host}`)) return false;
  return LOCAL_HOST_NAMES.includes(new URL(`http://${host}`).hostname);
};
