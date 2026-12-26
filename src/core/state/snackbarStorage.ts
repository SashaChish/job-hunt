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

export const toStoredNotice = (notice: SnackbarNotice): StoredNotice =>
  notice.isHeld
    ? { isHeld: true, message: toStoredMessage(notice.message), remainingMs: notice.remainingMs }
    : { isHeld: false, message: toStoredMessage(notice.message), expiresAt: notice.expiresAt };

const reviveNotice = (stored: StoredNotice, nowMs: number): SnackbarNotice | null => {
  const remainingMs = stored.isHeld ? stored.remainingMs : stored.expiresAt - nowMs;
  if (remainingMs <= 0) return null;
  return { message: stored.message, isHeld: false, expiresAt: nowMs + remainingMs };
};

export const readStoredNotice = (persisted: unknown, nowMs: number): SnackbarNotice | null => {
  const stored = storedSnackbarStateSchema.safeParse(persisted);
  if (!stored.success) return null;
  const { notice } = stored.data;
  return notice === null ? null : reviveNotice(notice, nowMs);
};
