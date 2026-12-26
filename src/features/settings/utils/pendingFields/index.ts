/** The fields with text typed in an add field that is not an entry yet, after one field reports. The same set comes back when nothing changed. */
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

/** Why a save is refused while text is waiting in add fields, naming the fields. */
export const pendingFieldsMessage = (labels: readonly string[]): string =>
  `Add or clear the text typed in ${labels.join(', ')} before saving.`;
