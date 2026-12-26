/**
 * This is spell_key in script/vocab.py. The test runs the Python on the same words, so a change to
 * one is a change to the other.
 */
const SOLID_LETTERS: Readonly<Record<string, string>> = {
  ł: 'l',
  Ł: 'L',
  ø: 'o',
  Ø: 'O',
  đ: 'd',
  Đ: 'D',
  ß: 'ss',
  æ: 'ae',
  Æ: 'AE',
  œ: 'oe',
  Œ: 'OE',
  ı: 'i',
  ŧ: 't',
  Ŧ: 'T',
};

const isAscii = (character: string): boolean => character.charCodeAt(0) < 128;

const foldText = (text: string): string =>
  Array.from(text.normalize('NFKD'), (character) => SOLID_LETTERS[character] ?? character)
    .filter(isAscii)
    .join('');

/** The + or # sticks to the end, so C++ and C# stay whole. */
const WORD = /[a-z0-9]+[+#]*/g;

export const wordKey = (word: string): string =>
  foldText(word).toLowerCase().match(WORD)?.join('') ?? '';

export const uniqueSpellings = (entries: readonly string[]): string[] => {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const key = wordKey(entry);
    const isKnown = key !== '' && seen.has(key);
    seen.add(key);
    return !isKnown;
  });
};
