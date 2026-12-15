import { z } from 'zod';
import { ROUTES } from '@/core/constants/routes';
import { applicationSchema, type Application, type StatusChange } from '@/core/schemas/applicationSchema';

const SAVE_ERROR_MESSAGE = 'The status was not saved. Try again.';

/** Sends one status change and returns what the server stored; null when the entry was removed. */
export const saveStatus = async (change: StatusChange): Promise<Application | null> => {
  let response: Response;
  try {
    response = await fetch(ROUTES.saveStatus, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(change),
    });
  } catch {
    throw new Error(SAVE_ERROR_MESSAGE);
  }
  if (!response.ok) throw new Error(response.status === 400 ? 'The server refused this change.' : SAVE_ERROR_MESSAGE);

  const body: unknown = await response.json();
  const result = z.nullable(applicationSchema).safeParse(body);
  if (!result.success) throw new Error('The status was saved, but the server answer could not be read.');
  return result.data;
};
