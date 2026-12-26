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

/** The list of the Boards tab is narrow. */
const SHOWN_ENTRIES = 2;

const listLine = (entries: readonly string[]): string => {
  const spelled = uniqueSpellings(entries);
  return spelled.length <= SHOWN_ENTRIES
    ? spelled.join(', ')
    : `${spelled.slice(0, SHOWN_ENTRIES).join(', ')} +${spelled.length - SHOWN_ENTRIES}`;
};

const optionLabel = (field: RuleField, value: string): string =>
  field.options?.find(({ value: option }) => option === value)?.label ?? value;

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
