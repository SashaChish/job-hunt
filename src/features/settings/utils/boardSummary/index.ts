import type { Board } from '@/core/schemas/boards';
import type { RuleField } from '@/core/schemas/ruleSections';
import { toBoolean, toNumber, toText, toStringList } from '@/core/utils/fieldValues';
import type { BoardValues } from '@/features/settings/types';

/** How many entries of a list its line shows before it counts the rest. The list of the Boards tab is narrow. */
const SHOWN_ENTRIES = 2;

const listLine = (entries: readonly string[]): string =>
  entries.length <= SHOWN_ENTRIES
    ? entries.join(', ')
    : `${entries.slice(0, SHOWN_ENTRIES).join(', ')} +${entries.length - SHOWN_ENTRIES}`;

/** What a field holds, in the fewest words; empty for a checkbox that is off or a number that is not one. */
const fieldLine = (field: RuleField, value: unknown): string => {
  switch (field.kind) {
    case 'stringList':
      return listLine(toStringList(value));
    case 'text':
      return toText(value);
    case 'number': {
      const amount = toNumber(value);
      return Number.isNaN(amount) ? '' : String(amount);
    }
    case 'checkbox':
      return toBoolean(value) ? 'On' : '';
    default: {
      const unhandled: never = field.kind;
      throw new Error(`Unknown field kind: ${unhandled}`);
    }
  }
};

/**
 * One line on what a board is asked for, for its row in the list: "Categories: frontend", "Keywords: react, frontend +2".
 * A board that is off starts with "Off. ", and one whose stored settings are not in the expected shape says so.
 */
export const boardSummary = (
  board: Board,
  { values, problem }: BoardValues,
  isOn: boolean,
): string => {
  const state = isOn ? '' : 'Off. ';
  if (board.fields.length === 0) return `${state}Nothing to set`;
  if (problem !== null) return `${state}Settings cannot be read`;
  const asked = board.fields
    .map((field) => ({ label: field.label, text: fieldLine(field, values[field.id]) }))
    .filter(({ text }) => text !== '')
    .map(({ label, text }) => `${label}: ${text}`);
  return state + (asked.join(' · ') || 'Nothing set');
};
