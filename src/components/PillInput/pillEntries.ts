import { pluralOf } from '@/core/utils/plural';
import { wordKey } from '@/core/utils/wordKey';

export interface SpellingDuplicate {
  readonly typed: string;
  readonly existing: string;
}

export interface MergedEntries {
  readonly entries: string[];
  readonly duplicates: readonly SpellingDuplicate[];
  readonly tooLong: readonly string[];
}

const ENTRY_LIST = new Intl.ListFormat('en-GB', { type: 'conjunction' });
const ENTRY_SEPARATORS = /[\n,;]+/;

export const splitEntries = (text: string): string[] =>
  text
    .split(ENTRY_SEPARATORS)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');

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
  readonly entries: string[];
  readonly duplicates: readonly SpellingDuplicate[];
  readonly tooLong: readonly string[];
}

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

export const refusedEntriesNote = (
  duplicates: readonly SpellingDuplicate[],
  tooLong: readonly string[],
  maxLength: number | undefined,
): string =>
  [
    ...(duplicates.length > 0 ? [duplicateNote(duplicates)] : []),
    ...(tooLong.length > 0
      ? [
          `${joinEntries(tooLong.map(shortened))} ${pluralOf(tooLong.length, 'has', 'have')} more than ${maxLength} characters, so ${pluralOf(tooLong.length, 'it was', 'they were')} not added.`,
        ]
      : []),
  ].join(' ');

export const duplicateNote = (duplicates: readonly SpellingDuplicate[]): string => {
  const alike = duplicates
    .filter(({ typed, existing }) => typed === existing)
    .map(({ typed }) => typed);
  const otherwise = duplicates.filter(({ typed, existing }) => typed !== existing);
  return [
    ...(alike.length > 0
      ? [`${joinEntries(alike)} ${pluralOf(alike.length, 'is', 'are')} already in the list.`]
      : []),
    ...otherwise.map(
      ({ typed, existing }) =>
        `${typed} is another spelling of ${existing}, which is already in the list.`,
    ),
  ].join(' ');
};

export const joinEntries = (entries: readonly string[]): string => ENTRY_LIST.format(entries);
