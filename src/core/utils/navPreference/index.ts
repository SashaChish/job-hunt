export const NAV_PREFERENCE_COOKIE = 'navPreference';

type NavPreference = 'open' | 'closed';

const OPEN: NavPreference = 'open';
const YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/** The value for document.cookie that keeps the side panel as it is on the next pages. */
export const toNavPreferenceCookie = (isOpen: boolean): string => {
  const preference: NavPreference = isOpen ? 'open' : 'closed';
  return `${NAV_PREFERENCE_COOKIE}=${preference}; path=/; max-age=${YEAR_IN_SECONDS}; SameSite=Lax`;
};

/** Whether the browser asks for an open side panel. A missing value and any other value read as closed. */
export const isNavPreferenceOpen = (cookieValue: string | undefined): boolean =>
  cookieValue === OPEN;
