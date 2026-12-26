export interface NewPair {
  readonly key: string;
  readonly name: string;
}

export type NewPairCheck =
  | { readonly kind: 'accepted'; readonly pair: NewPair }
  | { readonly kind: 'refused'; readonly note: string };

export const duplicateNote = (key: string): string => `${key} is already in the list.`;

/** Whether a typed token and name may be added to a list that holds the given tokens. A pair with no token or no name is not a company. */
export const checkNewPair = (
  heldKeys: readonly string[],
  typedKey: string,
  typedName: string,
  formatKey: (key: string) => string,
): NewPairCheck => {
  const key = formatKey(typedKey.trim());
  const name = typedName.trim();
  if (key === '') return { kind: 'refused', note: 'A company needs a token.' };
  if (name === '') return { kind: 'refused', note: 'A company needs a name.' };
  if (heldKeys.some((held) => held.trim() === key)) {
    return { kind: 'refused', note: duplicateNote(key) };
  }
  return { kind: 'accepted', pair: { key, name } };
};
