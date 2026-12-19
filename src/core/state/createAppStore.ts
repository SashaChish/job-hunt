import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
  subscribeWithSelector,
  type StateStorage,
} from 'zustand/middleware';
import { readStoredNotice, toStoredNotice } from './snackbarStorage';
import { createSnackbarSlice, type SnackbarSlice } from './snackbarSlice';

export type AppStore = SnackbarSlice;

const SNACKBAR_STORAGE_KEY = 'snackbarNotice';

/** The one store of the dashboard, made of its slices. It takes its storage as a parameter, so a test hands it a fake one. */
export const createAppStore = (getStorage: () => StateStorage) => {
  const store = create<AppStore>()(
    subscribeWithSelector(
      persist((...a) => ({ ...createSnackbarSlice(...a) }), {
        name: SNACKBAR_STORAGE_KEY,
        storage: createJSONStorage(getStorage),
        partialize: ({ notice }) => ({ notice: notice === null ? null : toStoredNotice(notice) }),
        merge: (persisted, current) => ({
          ...current,
          notice: readStoredNotice(persisted, Date.now()),
        }),
      }),
    ),
  );

  // The store ends a notice itself, so it ends on time also on a page that has no snackbar.
  let dismissTimer: ReturnType<typeof setTimeout> | undefined;
  store.subscribe(
    (state) => state.notice,
    (notice) => {
      clearTimeout(dismissTimer);
      if (notice === null || notice.isHeld) return;
      dismissTimer = setTimeout(
        () => store.getState().dismissNotice(),
        Math.max(0, notice.expiresAt - Date.now()),
      );
    },
    { fireImmediately: true },
  );

  return store;
};
