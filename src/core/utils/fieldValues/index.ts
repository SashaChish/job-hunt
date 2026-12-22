const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

const isNamedEntry = (entry: [string, unknown]): entry is [string, string] =>
  typeof entry[1] === 'string';

/** A field value in the type its editor needs. A value of another type counts as missing; the schema then reports it. */
export const toStringList = (value: unknown): string[] => (isStringList(value) ? value : []);

/** An object whose values are all strings, as the companies of a career page are kept. Values of another type are left out. */
export const toStringRecord = (value: unknown): Record<string, string> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(isNamedEntry))
    : {};

export const toText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** NaN for a value that is not a number, which is what an emptied number field holds. */
export const toNumber = (value: unknown): number =>
  typeof value === 'number' ? value : Number.NaN;

export const toBoolean = (value: unknown): boolean => value === true;
