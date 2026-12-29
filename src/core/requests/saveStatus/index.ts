import { z } from 'zod';
import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import {
  roleStatusSchema,
  type RoleStatus,
  type RoleStatusChange,
} from '@/core/schemas/roleStatus';

const NOT_SAVED_MESSAGE = 'The change was not saved. Try again.';

export type SaveStatusResult =
  | { readonly kind: 'saved'; readonly roleStatus: RoleStatus | null }
  | { readonly kind: 'refused'; readonly message: string }
  | { readonly kind: 'unreadable' };

export const saveStatus = async (change: RoleStatusChange): Promise<SaveStatusResult> => {
  const response = await postJson(ROUTES.saveStatus, change, NOT_SAVED_MESSAGE);
  if (!isSuccessful(response))
    return {
      kind: 'refused',
      message:
        response.status === 400 ? (readMessage(response) ?? NOT_SAVED_MESSAGE) : NOT_SAVED_MESSAGE,
    };

  const stored = z.nullable(roleStatusSchema).safeParse(response.data);
  return stored.success ? { kind: 'saved', roleStatus: stored.data } : { kind: 'unreadable' };
};
