import { z } from 'zod';

const UNREACHABLE_MESSAGE = 'The dashboard could not reach its server.';
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const messageSchema = z.object({ message: z.string() });

/** What a call gives back: the status and the body, which is undefined when the body is not JSON. */
export interface Answer {
  readonly status: number;
  readonly data: unknown;
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

// Every status resolves, because the callers decide by the response code. Reading the body sits inside the try, because a connection can drop halfway through.
const send = async (
  route: string,
  init: RequestInit,
  unreachableMessage: string,
): Promise<Answer> => {
  try {
    const response = await fetch(route, init);
    return { status: response.status, data: parseJson(await response.text()) };
  } catch {
    throw new Error(unreachableMessage);
  }
};

/** Reads a route. Throws only when the server cannot be reached at all. */
export const getJson = (route: string): Promise<Answer> =>
  send(route, { method: 'GET' }, UNREACHABLE_MESSAGE);

/** Sends a JSON body and returns the answer. Throws an Error that says `unreachableMessage` only when the server cannot be reached at all. */
export const postJson = (
  route: string,
  body: unknown,
  unreachableMessage = UNREACHABLE_MESSAGE,
): Promise<Answer> =>
  send(
    route,
    { method: 'POST', body: JSON.stringify(body), headers: JSON_HEADERS },
    unreachableMessage,
  );

/** Whether the server carried the request out, which is a status from 200 to 299. */
export const isSuccessful = ({ status }: Answer): boolean => status >= 200 && status < 300;

/** The message of an answer that refused or failed a request; null when the answer holds none. */
export const readMessage = ({ data }: Answer): string | null => {
  const answer = messageSchema.safeParse(data);
  return answer.success ? answer.data.message : null;
};
