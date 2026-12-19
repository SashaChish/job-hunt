/** The parameter of the search of filtered-out roles that holds the words to look for. */
export const SEARCH_QUERY_PARAMETER = 'q';

export const ROUTES = {
  today: '/',
  applications: '/applications',
  history: '/history',
  search: '/search',
  settings: '/settings',
  settingsSection: (section: string): string => `/settings/${section}`,
  day: (date: string): string => `/day/${date}`,
  saveStatus: '/api/status',
  saveSettings: '/api/settings',
  startRun: '/api/run',
  runStatus: '/api/run-status',
  saveSchedule: '/api/schedule',
  searchDropped: (query: string): string =>
    `/api/search/dropped?${new URLSearchParams({ [SEARCH_QUERY_PARAMETER]: query })}`,
} as const;
