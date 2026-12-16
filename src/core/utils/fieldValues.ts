const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

/** A field value in the type its editor needs. A value of another type counts as missing; the schema then reports it. */
export const toStringList = (value: unknown): string[] => (isStringList(value) ? value : []);

export const toText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** NaN for a value that is not a number, which is what an emptied number field holds. */
export const toNumber = (value: unknown): number => (typeof value === 'number' ? value : Number.NaN);

export const toBoolean = (value: unknown): boolean => value === true;
