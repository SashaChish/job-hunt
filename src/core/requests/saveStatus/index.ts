import { z } from 'zod';
import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import {
  applicationSchema,
  type Application,
  type StatusChange,
} from '@/core/schemas/applicationSchema';

const NOT_SAVED_MESSAGE = 'The status was not saved. Try again.';

/**
 * How a change ended: saved, with what the server stored (null when the role has no entry left); refused, with why;
 * or saved, though the answer could not be read.
 */
export type SaveStatusResult =
  | { readonly kind: 'saved'; readonly application: Application | null }
  | { readonly kind: 'refused'; readonly message: string }
  | { readonly kind: 'unreadable' };

/** Sends one status change. Throws an Error that says the status was not saved only when the server cannot be reached. */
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
