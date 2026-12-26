export interface Choice {
  readonly value: string;
  readonly label: string;
}

export const withheldChoices = (
  options: readonly Choice[],
  values: readonly string[],
): Choice[] => {
  const offered = new Set(options.map(({ value }) => value));
  return [...new Set(values)]
    .filter((value) => !offered.has(value))
    .map((value) => ({ value, label: value }));
};

export const toggleChoice = (
  options: readonly Choice[],
  values: readonly string[],
  toggled: string,
): string[] => {
  const next = new Set(values);
  if (next.has(toggled)) next.delete(toggled);
  else next.add(toggled);
  const offered = options.filter(({ value }) => next.has(value)).map(({ value }) => value);
  const kept = withheldChoices(options, values)
    .map(({ value }) => value)
    .filter((value) => next.has(value));
  return [...offered, ...kept];
};
