import { z } from 'zod';

const messageSchema = z.object({ message: z.string() });

/** Sends a JSON body and returns the answer. Throws only when the server cannot be reached at all. */
export const postJson = async (route: string, body: unknown): Promise<Response> => {
  try {
    return await fetch(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('The dashboard could not reach its server.');
  }
};

/** The body of an answer; undefined when it is not JSON. */
export const readAnswer = async (response: Response): Promise<unknown> => {
  try {
    return JSON.parse(await response.text());
  } catch {
    return undefined;
  }
};

/** The message of an answer that refused or failed a request; null when the answer holds none. */
export const readMessage = async (response: Response): Promise<string | null> => {
  const answer = messageSchema.safeParse(await readAnswer(response));
  return answer.success ? answer.data.message : null;
};
