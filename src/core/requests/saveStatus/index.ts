import { z } from 'zod';
import { isSuccessful, postJson } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import {
  applicationSchema,
  type Application,
  type StatusChange,
} from '@/core/schemas/applicationSchema';

const SAVE_ERROR_MESSAGE = 'The status was not saved. Try again.';

/** Sends one status change and returns what the server stored; null when the entry was removed. */
export const saveStatus = async (change: StatusChange): Promise<Application | null> => {
  const response = await postJson(ROUTES.saveStatus, change, SAVE_ERROR_MESSAGE);
  if (!isSuccessful(response))
    throw new Error(
      response.status === 400 ? 'The server refused this change.' : SAVE_ERROR_MESSAGE,
    );

  const result = z.nullable(applicationSchema).safeParse(response.data);
  if (!result.success)
    throw new Error('The status was saved, but the server answer could not be read.');
  return result.data;
};
