const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

export const toStringList = (value: unknown): string[] => (isStringList(value) ? value : []);

export const toText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** NaN is what an emptied number field holds. */
export const toNumber = (value: unknown): number =>
  typeof value === 'number' ? value : Number.NaN;

export const toBoolean = (value: unknown): boolean => value === true;
