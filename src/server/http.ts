const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** A JSON answer of an endpoint. */
export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

/** The parsed JSON body of a request; null when it is longer than `maxLength` or is not JSON. */
export const readJsonBody = async (request: Request, maxLength: number): Promise<unknown> => {
  const text = await request.text();
  if (text.length > maxLength) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
