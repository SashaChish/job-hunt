/** The parameter of the search of filtered-out roles that holds the words to look for. */
export const SEARCH_QUERY_PARAMETER = 'q';

/** The parameter of the History page that names the month its calendar shows, as YYYY-MM. */
export const MONTH_PARAMETER = 'month';

export const ROUTES = {
  today: '/',
  applications: '/applications',
  history: '/history',
  historyMonth: (month: string): string =>
    `/history?${new URLSearchParams({ [MONTH_PARAMETER]: month })}`,
  search: '/search',
  settings: '/settings',
  settingsBoards: '/settings/boards',
  settingsBoard: (key: string): string => `/settings/boards/${key}`,
  settingsGeneral: '/settings/general',
  settingsSection: (section: string): string => `/settings/general/${section}`,
  day: (date: string): string => `/day/${date}`,
  saveStatus: '/api/status',
  saveSettings: '/api/settings',
  startRun: '/api/run',
  runStatus: '/api/run-status',
  saveSchedule: '/api/schedule',
  searchDropped: (query: string): string =>
    `/api/search/dropped?${new URLSearchParams({ [SEARCH_QUERY_PARAMETER]: query })}`,
} as const;
