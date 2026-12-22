import { Checkbox } from '@/components/Checkbox/Checkbox';
import { ChoiceList } from '@/components/ChoiceList/ChoiceList';
import { NumberField } from '@/components/NumberField/NumberField';
import { PairInput, type NamedEntry } from '@/components/PairInput/PairInput';
import { PillInput } from '@/components/PillInput/PillInput';
import { SelectField } from '@/components/SelectField/SelectField';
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
  onChange: (value: unknown) => void;
}

const toNamedEntries = (value: unknown): NamedEntry[] =>
  Object.entries(toStringRecord(value)).map(([key, name]) => ({ key, name }));

/** A career page knows a company by a token in lower case. */
const toLowerCase = (key: string): string => key.toLowerCase();

/**
 * The editor that fits a field: pills, a text, a number, a checkbox, ticks among a fixed set, a picker of one value,
 * or rows of a token and a name. An emptied number field holds null, which the schema refuses.
 */
export const RuleFieldInput = ({ field, value, isDisabled, onChange }: RuleFieldInputProps) => {
  switch (field.kind) {
    case 'stringList':
      return (
        <PillInput
          label={field.label}
          values={toStringList(value)}
          isDisabled={isDisabled}
          maxLength={MAX_RULE_ENTRY_LENGTH}
          onChange={onChange}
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
        <ChoiceList
          label={field.label}
          options={field.options ?? []}
          values={toStringList(value)}
          isDisabled={isDisabled}
          onChange={onChange}
        />
      );
    case 'select':
      return (
        <SelectField
          label={field.label}
          options={field.options ?? []}
          value={toText(value)}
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
        />
      );
    default: {
      const unhandled: never = field.kind;
      throw new Error(`Unknown field kind: ${unhandled}`);
    }
  }
};
