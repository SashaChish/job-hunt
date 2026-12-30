import type { Status } from './statuses';

export const SEARCH_QUERY_PARAMETER = 'q';
export const SEARCH_STATUS_PARAMETER = 'status';

export const MONTH_PARAMETER = 'month';

export const ROUTES = {
  dashboard: '/',
  review: '/review',
  history: '/history',
  historyMonth: (month: string): string =>
    `/history?${new URLSearchParams({ [MONTH_PARAMETER]: month })}`,
  search: '/search',
  searchFor: (query: string, status: Status): string =>
    `/search?${new URLSearchParams({ [SEARCH_QUERY_PARAMETER]: query, [SEARCH_STATUS_PARAMETER]: status })}`,
  settings: '/settings',
  settingsBoards: '/settings/boards',
  settingsBoard: (key: string): string => `/settings/boards/${key}`,
  settingsGeneral: '/settings/general',
  settingsSection: (section: string): string => `/settings/general/${section}`,
  day: (date: string): string => `/day/${date}`,
  saveStatus: '/api/status',
  saveSettings: '/api/settings',
  removeRolePreset: '/api/role-presets/remove',
  setCareerCompanyState: '/api/career-companies/state',
  addCareerCompany: '/api/career-companies/add',
  startRun: '/api/run',
  runStatus: '/api/run-status',
  saveSchedule: '/api/schedule',
  searchDropped: (query: string): string =>
    `/api/search/dropped?${new URLSearchParams({ [SEARCH_QUERY_PARAMETER]: query })}`,
} as const;
