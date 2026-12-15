export const ROUTES = {
  today: '/',
  applications: '/applications',
  history: '/history',
  search: '/search',
  day: (date: string): string => `/day/${date}`,
  pdf: (date: string): string => `/pdf/${date}`,
  saveStatus: '/api/status',
} as const;
