import { Checkbox } from '@/components/Checkbox/Checkbox';
import { ChipGroup } from '@/components/ChipGroup/ChipGroup';
import { NumberField } from '@/components/NumberField/NumberField';
import { PairInput, type NamedEntry } from '@/components/PairInput/PairInput';
import { PillInput, type OfferedEntries } from '@/components/PillInput/PillInput';
import { TextField } from '@/components/TextField/TextField';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';
import type { RuleField } from '@/core/schemas/ruleSections';
import {
  toBoolean,
  toNumber,
  toText,
  toStringList,
  toStringRecord,
} from '@/core/utils/fieldValues';

interface RuleFieldInputProps {
  field: RuleField;
  value: unknown;
  isDisabled: boolean;
  /** For words to search a board for: the entries offered to pick. */
  offered?: OfferedEntries;
  onChange: (value: unknown) => void;
  /** Called when text typed in an add field, not yet an entry, appears or goes. */
  onPendingChange: (hasPending: boolean) => void;
}

const toNamedEntries = (value: unknown): NamedEntry[] =>
  Object.entries(toStringRecord(value)).map(([key, name]) => ({ key, name }));

/** A career page knows a company by a token in lower case. */
const toLowerCase = (key: string): string => key.toLowerCase();

/**
 * The editor that fits a field: pills, words to search a board for, a text, a number, a checkbox, chips of a fixed set,
 * or rows of a token and a name. An emptied number field holds null, which the schema refuses.
 */
export const RuleFieldInput = ({
  field,
  value,
  isDisabled,
  offered,
  onChange,
  onPendingChange,
}: RuleFieldInputProps) => {
  switch (field.kind) {
    case 'stringList':
    case 'searchWords':
      return (
        <PillInput
          label={field.label}
          values={toStringList(value)}
          isDisabled={isDisabled}
          maxLength={MAX_RULE_ENTRY_LENGTH}
          offered={field.kind === 'searchWords' ? offered : undefined}
          onChange={onChange}
          onPendingChange={onPendingChange}
        />
      );
    case 'text':
      return (
        <TextField
          label={field.label}
          value={toText(value)}
          isDisabled={isDisabled}
          onChange={onChange}
        />
      );
    case 'number': {
      const amount = toNumber(value);
      return (
        <NumberField
          label={field.label}
          value={Number.isNaN(amount) ? null : amount}
          min={0}
          isDisabled={isDisabled}
          onChange={onChange}
        />
      );
    }
    case 'checkbox':
      return (
        <Checkbox
          label={field.label}
          isChecked={toBoolean(value)}
          isDisabled={isDisabled}
          onChange={onChange}
        />
      );
    case 'choiceList':
      return (
        <ChipGroup
          label={field.label}
          options={field.options ?? []}
          values={toStringList(value)}
          isDisabled={isDisabled}
          onChange={onChange}
        />
      );
    case 'pairs':
      return (
        <PairInput
          label={field.label}
          entries={toNamedEntries(value)}
          isDisabled={isDisabled}
          formatKey={toLowerCase}
          onChange={(entries) =>
            onChange(Object.fromEntries(entries.map(({ key, name }) => [key, name])))
          }
          onPendingChange={onPendingChange}
        />
      );
    default: {
      const unhandled: never = field.kind;
      throw new Error(`Unknown field kind: ${unhandled}`);
    }
  }
};
