import { createAppStore } from './createAppStore';

export { createAppStore, type AppStore } from './createAppStore';
export type { SnackbarNotice, SnackbarSlice } from './snackbarSlice';

/** The store of the dashboard. Its storage is per tab, so a notice never turns up in another tab. */
export const useAppStore = createAppStore(() => sessionStorage);
