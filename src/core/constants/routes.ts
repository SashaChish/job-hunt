export const ROUTES = {
  today: '/',
  applications: '/applications',
  history: '/history',
  search: '/search',
  settings: '/settings',
  day: (date: string): string => `/day/${date}`,
  pdf: (date: string): string => `/pdf/${date}`,
  saveStatus: '/api/status',
  saveSettings: '/api/settings',
  startRun: '/api/run',
  runStatus: '/api/run-status',
  saveSchedule: '/api/schedule',
} as const;
