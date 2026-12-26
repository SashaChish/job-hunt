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

/** The names this machine is reached by: a Host header with any other name is a request meant for another site. */
const LOCAL_HOST_NAMES: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

/** Whether a Host header names this machine, on any port. */
export const isLocalHost = (host: string | null): boolean => {
  if (host === null || !URL.canParse(`http://${host}`)) return false;
  return LOCAL_HOST_NAMES.includes(new URL(`http://${host}`).hostname);
};
