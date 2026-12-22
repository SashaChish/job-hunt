/**
 * Where a remote role may be done from. script/vocab.py knows the words a location uses to say each one ("Poland",
 * "polska", "EMEA", "EU", "Anywhere in the World").
 */
export const REMOTE_REGIONS = [
  { id: 'poland', label: 'Poland' },
  { id: 'europe', label: 'Europe' },
  { id: 'worldwide', label: 'Worldwide' },
] as const;

export type RemoteRegion = (typeof REMOTE_REGIONS)[number]['id'];
