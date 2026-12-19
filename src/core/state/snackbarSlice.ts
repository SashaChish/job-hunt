import type { StateCreator } from 'zustand';
import { SNACKBAR_DURATION_MS } from '@/core/constants/limits';
import type { SnackbarMessage } from '@/core/schemas/snackbarSchema';

/** A notice while it counts down, until expiresAt. */
interface CountdownNotice {
  readonly message: SnackbarMessage;
  readonly isHeld: false;
  readonly expiresAt: number;
}

/** A notice while a hover or a focus holds it, with the time it still has when it counts on. */
interface HeldNotice {
  readonly message: SnackbarMessage;
  readonly isHeld: true;
  readonly remainingMs: number;
}

export type SnackbarNotice = CountdownNotice | HeldNotice;

export interface SnackbarSlice {
  /** What the snackbar shows, or null while it shows nothing. */
  notice: SnackbarNotice | null;
  /** Shows a message in the place of the one that is showing, if there is one. */
  showNotice: (message: SnackbarMessage) => void;
  dismissNotice: () => void;
  /** Keeps the notice for as long as something holds it. Holding one that is held changes nothing. */
  holdNotice: () => void;
  /** Counts on from the time a held notice still had. */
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
