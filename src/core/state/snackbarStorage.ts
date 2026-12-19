import {
  storedSnackbarStateSchema,
  type SnackbarMessage,
  type StoredMessage,
  type StoredNotice,
} from '@/core/schemas/snackbarSchema';
import type { SnackbarNotice } from './snackbarSlice';

const toStoredMessage = ({ kind, title, text, action }: SnackbarMessage): StoredMessage => ({
  kind,
  title,
  text,
  action: action !== undefined && 'href' in action ? action : undefined,
});

/** A notice as session storage takes it: an action that runs a function of its page is not kept. */
export const toStoredNotice = (notice: SnackbarNotice): StoredNotice =>
  notice.isHeld
    ? { isHeld: true, message: toStoredMessage(notice.message), remainingMs: notice.remainingMs }
    : { isHeld: false, message: toStoredMessage(notice.message), expiresAt: notice.expiresAt };

/** The notice the page before left, while it still has time. One it left held counts on at once: nothing holds it here. */
export const reviveNotice = (stored: StoredNotice, nowMs: number): SnackbarNotice | null => {
  const remainingMs = stored.isHeld ? stored.remainingMs : stored.expiresAt - nowMs;
  if (remainingMs <= 0) return null;
  return { message: stored.message, isHeld: false, expiresAt: nowMs + remainingMs };
};

/** What a page reads back from the record in storage. A damaged one, or one from another version, gives no notice. */
export const readStoredNotice = (persisted: unknown, nowMs: number): SnackbarNotice | null => {
  const stored = storedSnackbarStateSchema.safeParse(persisted);
  if (!stored.success) return null;
  const { notice } = stored.data;
  return notice === null ? null : reviveNotice(notice, nowMs);
};
