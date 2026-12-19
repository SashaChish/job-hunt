/** True when every word of the query occurs in one of the fields, ignoring case. */
export const matchesQuery = (query: string, ...fields: readonly string[]): boolean => {
  const haystack = fields.join(' ').toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '')
    .every((word) => haystack.includes(word));
};
