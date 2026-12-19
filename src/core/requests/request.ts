import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios';
import { z } from 'zod';

const UNREACHABLE_MESSAGE = 'The dashboard could not reach its server.';
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const messageSchema = z.object({ message: z.string() });

// Every status resolves, because the callers decide by the response code; axios rejects the others by default.
const client = axios.create({ validateStatus: () => true });

/** Sends a request and returns the answer, whatever its status. Throws an Error that says `unreachableMessage` when the server gives no answer. */
const send = async (
  config: AxiosRequestConfig<unknown>,
  unreachableMessage: string,
): Promise<AxiosResponse<unknown>> => {
  try {
    return await client.request<unknown>(config);
  } catch {
    throw new Error(unreachableMessage);
  }
};

/** Reads a route. Throws only when the server cannot be reached at all. */
export const getJson = (route: string): Promise<AxiosResponse<unknown>> =>
  send({ url: route, method: 'GET' }, UNREACHABLE_MESSAGE);

/** Sends a JSON body and returns the answer. Throws an Error that says `unreachableMessage` only when the server cannot be reached at all. */
export const postJson = (
  route: string,
  body: unknown,
  unreachableMessage = UNREACHABLE_MESSAGE,
): Promise<AxiosResponse<unknown>> =>
  send({ url: route, method: 'POST', data: body, headers: JSON_HEADERS }, unreachableMessage);

/** Whether the server carried the request out, which is a status from 200 to 299. */
export const isSuccessful = ({ status }: AxiosResponse<unknown>): boolean =>
  status >= 200 && status < 300;

/** The message of an answer that refused or failed a request; null when the answer holds none. */
export const readMessage = ({ data }: AxiosResponse<unknown>): string | null => {
  const answer = messageSchema.safeParse(data);
  return answer.success ? answer.data.message : null;
};
