import { getJson, isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import { runStatusSchema, type RunStatus } from '@/core/schemas/runSchema';

export type RunRequestResult =
  | { readonly kind: 'started'; readonly status: RunStatus }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'failed'; readonly message: string };

const START_FAILED_MESSAGE = 'The run could not be started.';
const UNREADABLE_ANSWER_MESSAGE = 'The server answer could not be read.';

const parseStatus = (answer: unknown): RunStatus => {
  const status = runStatusSchema.safeParse(answer);
  if (!status.success) throw new Error(UNREADABLE_ANSWER_MESSAGE);
  return status.data;
};

/** The latest runs and the state of the newest one. Throws when the server cannot be reached or its answer makes no sense. */
export const fetchRunStatus = async (): Promise<RunStatus> =>
  parseStatus((await getJson(ROUTES.runStatus)).data);

/** Asks the server to start a run. A run that is refused or fails to start is a result, not an exception. */
export const requestRun = async (): Promise<RunRequestResult> => {
  const response = await postJson(ROUTES.startRun, {});
  if (response.status === 409) return { kind: 'conflict' };
  if (response.status === 500)
    return { kind: 'failed', message: readMessage(response) ?? START_FAILED_MESSAGE };
  if (!isSuccessful(response)) return { kind: 'failed', message: START_FAILED_MESSAGE };
  return { kind: 'started', status: parseStatus(response.data) };
};
