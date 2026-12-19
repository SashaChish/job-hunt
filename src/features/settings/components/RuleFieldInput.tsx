import { Checkbox } from '@/components/Checkbox/Checkbox';
import { NumberField } from '@/components/NumberField/NumberField';
import { PillInput } from '@/components/PillInput/PillInput';
import { TextField } from '@/components/TextField/TextField';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';
import type { RuleField } from '@/core/schemas/ruleSections';
import { toBoolean, toNumber, toText, toStringList } from '@/core/utils/fieldValues';
import { BoardsInput } from './BoardsInput';

interface RuleFieldInputProps {
  field: RuleField;
  value: unknown;
  isDisabled: boolean;
  onChange: (value: unknown) => void;
}

/** The editor that fits a field: pills, a text, a number, a checkbox or the boards. An emptied number field holds null, which the schema refuses. */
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
    case 'boards':
      return (
        <BoardsInput
          label={field.label}
          disabledBoards={toStringList(value)}
          isDisabled={isDisabled}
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
    default: {
      const unhandled: never = field.kind;
      throw new Error(`Unknown field kind: ${unhandled}`);
    }
  }
};
