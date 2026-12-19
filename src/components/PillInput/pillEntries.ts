export interface MergedEntries {
  /** The entries of the text that are new. Empty when one of them is too long. */
  readonly entries: string[];
  /** The entries of the text that the list holds already, or that the text holds twice. */
  readonly duplicates: string[];
  /** True when an entry of the text is longer than the maximum. Nothing is added then, so the text can be corrected as a whole. */
  readonly isTooLong: boolean;
}

const ENTRY_SEPARATORS = /[\n,;]+/;

/** The entries in a typed or pasted text: split at line breaks, commas and semicolons, trimmed, without the empty ones. */
export const splitEntries = (text: string): string[] =>
  text
    .split(ENTRY_SEPARATORS)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');

/** The entries of a text that the list does not hold yet, and those it holds already. */
export const mergeEntries = (
  existing: readonly string[],
  text: string,
  maxLength?: number,
): MergedEntries => {
  const known = new Set(existing);
  const entries: string[] = [];
  const duplicates: string[] = [];
  let isTooLong = false;
  for (const entry of splitEntries(text)) {
    if (maxLength !== undefined && entry.length > maxLength) isTooLong = true;
    else if (known.has(entry)) duplicates.push(entry);
    else {
      known.add(entry);
      entries.push(entry);
    }
  }
  return { entries: isTooLong ? [] : entries, duplicates, isTooLong };
};

/** "react", "react and redux", "react, redux and vue". */
export const joinEntries = (entries: readonly string[]): string => {
  const last = entries.at(-1);
  if (last === undefined) return '';
  return entries.length === 1 ? last : `${entries.slice(0, -1).join(', ')} and ${last}`;
};
