export const REMOTE_REGIONS = [
  { id: 'poland', label: 'Poland' },
  { id: 'europe', label: 'Europe' },
  { id: 'worldwide', label: 'Worldwide' },
] as const;

export type RemoteRegion = (typeof REMOTE_REGIONS)[number]['id'];
