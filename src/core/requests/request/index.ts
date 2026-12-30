import { z } from 'zod';

const UNREACHABLE_MESSAGE = 'The dashboard could not reach its server.';
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const messageSchema = z.object({ message: z.string() });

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

export const getJson = (route: string): Promise<Answer> =>
  send(route, { method: 'GET' }, UNREACHABLE_MESSAGE);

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

export const isSuccessful = ({ status }: Answer): boolean => status >= 200 && status < 300;

export const readMessage = ({ data }: Answer): string | null => {
  const answer = messageSchema.safeParse(data);
  return answer.success ? answer.data.message : null;
};

interface DataRequest<Schema extends z.ZodType> {
  route: string;
  body: unknown;
  schema: Schema;
  refusedStatuses: readonly number[];
  failedMessage: string;
  unreadableMessage: string;
}

export const postForData = async <Schema extends z.ZodType>({
  route,
  body,
  schema,
  refusedStatuses,
  failedMessage,
  unreadableMessage,
}: DataRequest<Schema>): Promise<z.output<Schema>> => {
  const answer = await postJson(route, body);
  if (refusedStatuses.includes(answer.status))
    throw new Error(readMessage(answer) ?? failedMessage);
  if (!isSuccessful(answer)) throw new Error(failedMessage);

  const data = schema.safeParse(answer.data);
  if (!data.success) throw new Error(unreadableMessage);
  return data.data;
};
