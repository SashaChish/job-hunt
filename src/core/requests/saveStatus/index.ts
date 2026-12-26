import { z } from 'zod';
import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import {
  applicationSchema,
  type Application,
  type StatusChange,
} from '@/core/schemas/applicationSchema';

const NOT_SAVED_MESSAGE = 'The status was not saved. Try again.';

export type SaveStatusResult =
  | { readonly kind: 'saved'; readonly application: Application | null }
  | { readonly kind: 'refused'; readonly message: string }
  | { readonly kind: 'unreadable' };

export const saveStatus = async (change: StatusChange): Promise<SaveStatusResult> => {
  const response = await postJson(ROUTES.saveStatus, change, NOT_SAVED_MESSAGE);
  if (!isSuccessful(response))
    return {
      kind: 'refused',
      message:
        response.status === 400 ? (readMessage(response) ?? NOT_SAVED_MESSAGE) : NOT_SAVED_MESSAGE,
    };

  const stored = z.nullable(applicationSchema).safeParse(response.data);
  return stored.success ? { kind: 'saved', application: stored.data } : { kind: 'unreadable' };
};
