import { wordKey } from '@/core/utils/wordKey';

/** An entry that the list holds already, spelled the same or in another way. */
export interface SpellingDuplicate {
  /** What was typed. */
  readonly typed: string;
  /** The entry of the list, spelled as it is there. */
  readonly existing: string;
}

export interface MergedEntries {
  /** The entries of the text that are new and not too long. */
  readonly entries: string[];
  /** The entries of the text that the list holds already, or that the text holds twice. */
  readonly duplicates: readonly SpellingDuplicate[];
  /** The entries of the text that are longer than the maximum. They are not added, so they can be corrected. */
  readonly tooLong: readonly string[];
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
  const tooLong: string[] = [];
  for (const entry of splitEntries(text)) {
    if (maxLength !== undefined && entry.length > maxLength) tooLong.push(entry);
    else {
      const known = spelled.get(wordKey(entry));
      if (known === undefined) {
        spelled.set(wordKey(entry), entry);
        entries.push(entry);
      } else duplicates.push({ typed: entry, existing: known });
    }
  }
  return { entries, duplicates, tooLong };
};

export interface ReplacedEntry {
  /** The whole list after the edit. */
  readonly entries: string[];
  readonly duplicates: readonly SpellingDuplicate[];
  readonly tooLong: readonly string[];
}

/**
 * The list after the entry at an index is edited to a text. Commas split the text into entries as they do when one is
 * added; an empty text removes the entry, and a text with nothing new in it leaves the entry as it was.
 */
export const replaceEntry = (
  entries: readonly string[],
  index: number,
  text: string,
  maxLength?: number,
): ReplacedEntry => {
  const others = entries.filter((_, position) => position !== index);
  const merged = mergeEntries(others, text, maxLength);
  const { duplicates, tooLong } = merged;
  const isRefused = merged.entries.length === 0 && (duplicates.length > 0 || tooLong.length > 0);
  if (isRefused) return { entries: [...entries], duplicates, tooLong };
  return {
    entries: [...entries.slice(0, index), ...merged.entries, ...entries.slice(index + 1)],
    duplicates,
    tooLong,
  };
};

const NOTE_ENTRY_LENGTH = 24;

const shortened = (entry: string): string =>
  entry.length > NOTE_ENTRY_LENGTH ? `${entry.slice(0, NOTE_ENTRY_LENGTH)}…` : entry;

/** The note for entries that were not added: those the list holds already, and those over the maximum, named by their start. */
export const refusedEntriesNote = (
  duplicates: readonly SpellingDuplicate[],
  tooLong: readonly string[],
  maxLength: number | undefined,
): string =>
  [
    ...(duplicates.length > 0 ? [duplicateNote(duplicates)] : []),
    ...(tooLong.length > 0
      ? [
          `${joinEntries(tooLong.map(shortened))} ${tooLong.length === 1 ? 'has' : 'have'} more than ${maxLength} characters, so ${tooLong.length === 1 ? 'it was' : 'they were'} not added.`,
        ]
      : []),
  ].join(' ');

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
