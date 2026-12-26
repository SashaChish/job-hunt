import type { StateCreator } from 'zustand';
import { SNACKBAR_DURATION_MS } from '@/core/constants/limits';
import type { SnackbarMessage } from '@/core/schemas/snackbarSchema';

interface CountdownNotice {
  readonly message: SnackbarMessage;
  readonly isHeld: false;
  readonly expiresAt: number;
}

interface HeldNotice {
  readonly message: SnackbarMessage;
  readonly isHeld: true;
  readonly remainingMs: number;
}

export type SnackbarNotice = CountdownNotice | HeldNotice;

export interface SnackbarSlice {
  notice: SnackbarNotice | null;
  showNotice: (message: SnackbarMessage) => void;
  dismissNotice: () => void;
  holdNotice: () => void;
  resumeNotice: () => void;
}

export const createSnackbarSlice: StateCreator<SnackbarSlice, [], [], SnackbarSlice> = (set) => ({
  notice: null,
  showNotice: (message) =>
    set({ notice: { message, isHeld: false, expiresAt: Date.now() + SNACKBAR_DURATION_MS } }),
  dismissNotice: () => set({ notice: null }),
  holdNotice: () =>
    set((state) => {
      if (state.notice === null || state.notice.isHeld) return state;
      const remainingMs = Math.max(0, state.notice.expiresAt - Date.now());
      return { notice: { message: state.notice.message, isHeld: true, remainingMs } };
    }),
  resumeNotice: () =>
    set((state) => {
      if (state.notice === null || !state.notice.isHeld) return state;
      return {
        notice: {
          message: state.notice.message,
          isHeld: false,
          expiresAt: Date.now() + state.notice.remainingMs,
        },
      };
    }),
});
