export const uniqueSorted = (values: readonly string[]): string[] =>
  [...new Set(values)].toSorted();
