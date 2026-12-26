import { createAppStore } from './createAppStore';

/** The store of the dashboard. Its storage is per tab, so a notice never turns up in another tab. */
export const useAppStore = createAppStore(() => sessionStorage);
