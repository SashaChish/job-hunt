export const withPendingField = (
  pending: ReadonlySet<string>,
  fieldId: string,
  hasPending: boolean,
): ReadonlySet<string> => {
  if (pending.has(fieldId) === hasPending) return pending;
  const next = new Set(pending);
  if (hasPending) next.add(fieldId);
  else next.delete(fieldId);
  return next;
};

export const pendingFieldsMessage = (labels: readonly string[]): string =>
  `Add or clear the text typed in ${labels.join(', ')} before saving.`;
