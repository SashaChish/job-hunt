import { postJson, readAnswer, readMessage } from '@/core/api/request';
import { ROUTES } from '@/core/constants/routes';
import { runStatusSchema, type RunStatus } from '@/core/schemas/runSchema';

export type RunRequestResult =
  | { readonly kind: 'started'; readonly status: RunStatus }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'failed'; readonly message: string };

const START_FAILED_MESSAGE = 'The run could not be started.';
const UNREADABLE_ANSWER_MESSAGE = 'The server answer could not be read.';

const parseStatus = async (response: Response): Promise<RunStatus> => {
  const status = runStatusSchema.safeParse(await readAnswer(response));
  if (!status.success) throw new Error(UNREADABLE_ANSWER_MESSAGE);
  return status.data;
};

/** The latest runs and the state of the newest one. Throws when the server cannot be reached or its answer makes no sense. */
export const fetchRunStatus = async (): Promise<RunStatus> => parseStatus(await fetch(ROUTES.runStatus));

/** Asks the server to start a run. A run that is refused or fails to start is a result, not an exception. */
export const requestRun = async (): Promise<RunRequestResult> => {
  const response = await postJson(ROUTES.startRun, {});
  if (response.status === 409) return { kind: 'conflict' };
  if (response.status === 500) return { kind: 'failed', message: (await readMessage(response)) ?? START_FAILED_MESSAGE };
  if (!response.ok) return { kind: 'failed', message: START_FAILED_MESSAGE };
  return { kind: 'started', status: await parseStatus(response) };
};
