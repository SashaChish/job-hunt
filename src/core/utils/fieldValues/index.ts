const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

const isNamedEntry = (entry: [string, unknown]): entry is [string, string] =>
  typeof entry[1] === 'string';

export const toStringList = (value: unknown): string[] => (isStringList(value) ? value : []);

export const toStringRecord = (value: unknown): Record<string, string> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(isNamedEntry))
    : {};

export const toText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** NaN is what an emptied number field holds. */
export const toNumber = (value: unknown): number =>
  typeof value === 'number' ? value : Number.NaN;

export const toBoolean = (value: unknown): boolean => value === true;
