import type { Board } from '@/core/schemas/boards';
import type { RuleField } from '@/core/schemas/ruleSections';
import {
  toBoolean,
  toNumber,
  toText,
  toStringList,
  toStringRecord,
} from '@/core/utils/fieldValues';
import { uniqueSpellings } from '@/core/utils/wordKey';
import type { BoardValues } from '@/features/settings/types';

/** How many entries of a list its line shows before it counts the rest. The list of the Boards tab is narrow. */
const SHOWN_ENTRIES = 2;

/** A list as its line shows it: entries spelled the same count once. */
const listLine = (entries: readonly string[]): string => {
  const spelled = uniqueSpellings(entries);
  return spelled.length <= SHOWN_ENTRIES
    ? spelled.join(', ')
    : `${spelled.slice(0, SHOWN_ENTRIES).join(', ')} +${spelled.length - SHOWN_ENTRIES}`;
};

/** A value of a picker as it is shown there; a stored value the picker no longer offers is shown as it is stored. */
const optionLabel = (field: RuleField, value: string): string =>
  field.options?.find(({ value: option }) => option === value)?.label ?? value;

/** What a field holds, in the fewest words; empty for a checkbox that is off or a number that is not one. */
const fieldLine = (field: RuleField, value: unknown): string => {
  switch (field.kind) {
    case 'stringList':
    case 'searchWords':
      return listLine(toStringList(value));
    case 'choiceList':
      return listLine(toStringList(value).map((entry) => optionLabel(field, entry)));
    case 'pairs':
      return String(Object.keys(toStringRecord(value)).length);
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
 * One line on what a board is asked for, for its row in the list: "Search for: Frontend", "Search for: react,
 * frontend +2", "Companies to read: 16". A board that cannot be asked for anything says what a run reads: "Levels
 * only". A board that is off starts with "Off. ", one of which nothing is stored yet says so, and one whose stored
 * settings are not in the expected shape says so.
 */
export const boardSummary = (
  board: Board,
  { values, problem, startsBlank }: BoardValues,
  isOn: boolean,
): string => {
  const state = isOn ? '' : 'Off. ';
  if (board.fields.length === 0) {
    return state + (board.search.kind === 'none' ? board.search.summary : 'Nothing to set');
  }
  if (problem !== null) return `${state}Settings cannot be read`;
  if (startsBlank) return `${state}Not set up yet`;
  const asked = board.fields
    .map((field) => ({ label: field.label, text: fieldLine(field, values[field.id]) }))
    .filter(({ text }) => text !== '')
    .map(({ label, text }) => `${label}: ${text}`);
  return state + (asked.join(' · ') || 'Nothing set');
};
