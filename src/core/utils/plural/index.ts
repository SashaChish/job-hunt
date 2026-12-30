export const pluralOf = (count: number, one: string, many: string): string =>
  count === 1 ? one : many;

export const countOf = (count: number, one: string, many: string): string =>
  `${count} ${pluralOf(count, one, many)}`;
