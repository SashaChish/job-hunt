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
} as const;
