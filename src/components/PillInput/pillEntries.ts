import { wordKey } from '@/core/utils/wordKey';

/** An entry that the list holds already, spelled the same or in another way. */
export interface SpellingDuplicate {
  /** What was typed. */
  readonly typed: string;
  /** The entry of the list, spelled as it is there. */
  readonly existing: string;
}

export interface MergedEntries {
  /** The entries of the text that are new. Empty when one of them is too long. */
  readonly entries: string[];
  /** The entries of the text that the list holds already, or that the text holds twice. */
  readonly duplicates: readonly SpellingDuplicate[];
  /** True when an entry of the text is longer than the maximum. Nothing is added then, so the text can be corrected as a whole. */
  readonly isTooLong: boolean;
}

const ENTRY_LIST = new Intl.ListFormat('en-GB', { type: 'conjunction' });
const ENTRY_SEPARATORS = /[\n,;]+/;

/** The entries in a typed or pasted text: split at line breaks, commas and semicolons, trimmed, without the empty ones. */
export const splitEntries = (text: string): string[] =>
  text
    .split(ENTRY_SEPARATORS)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');

/** The entries of a text that the list does not hold yet, and those it holds already under the same spelling or another. */
export const mergeEntries = (
  existing: readonly string[],
  text: string,
  maxLength?: number,
): MergedEntries => {
  const spelled = new Map<string, string>();
  for (const entry of existing) {
    if (!spelled.has(wordKey(entry))) spelled.set(wordKey(entry), entry);
  }
  const entries: string[] = [];
  const duplicates: SpellingDuplicate[] = [];
  let isTooLong = false;
  for (const entry of splitEntries(text)) {
    if (maxLength !== undefined && entry.length > maxLength) isTooLong = true;
    else {
      const known = spelled.get(wordKey(entry));
      if (known === undefined) {
        spelled.set(wordKey(entry), entry);
        entries.push(entry);
      } else duplicates.push({ typed: entry, existing: known });
    }
  }
  return { entries: isTooLong ? [] : entries, duplicates, isTooLong };
};

/** The note for the entries a list holds already: "react is already in the list.", or "front-end is another spelling of frontend, which is already in the list." */
export const duplicateNote = (duplicates: readonly SpellingDuplicate[]): string => {
  const alike = duplicates
    .filter(({ typed, existing }) => typed === existing)
    .map(({ typed }) => typed);
  const otherwise = duplicates.filter(({ typed, existing }) => typed !== existing);
  return [
    ...(alike.length > 0
      ? [`${joinEntries(alike)} ${alike.length === 1 ? 'is' : 'are'} already in the list.`]
      : []),
    ...otherwise.map(
      ({ typed, existing }) =>
        `${typed} is another spelling of ${existing}, which is already in the list.`,
    ),
  ].join(' ');
};

/** "react", "react and redux", "react, redux and vue". */
export const joinEntries = (entries: readonly string[]): string => ENTRY_LIST.format(entries);
