import { Checkbox } from '@/components/Checkbox/Checkbox';
import { ChipGroup } from '@/components/ChipGroup/ChipGroup';
import { NumberField } from '@/components/NumberField/NumberField';
import { PillInput } from '@/components/PillInput/PillInput';
import { TextField } from '@/components/TextField/TextField';
import { MAX_RULE_ENTRY_LENGTH } from '@/core/constants/limits';
import type { RuleField } from '@/core/schemas/ruleSections';
import { toBoolean, toNumber, toText, toStringList } from '@/core/utils/fieldValues';

interface RuleFieldInputProps {
  field: RuleField;
  value: unknown;
  isDisabled: boolean;
  onChange: (value: unknown) => void;
  onPendingChange: (hasPending: boolean) => void;
}

export const RuleFieldInput = ({
  field,
  value,
  isDisabled,
  onChange,
  onPendingChange,
}: RuleFieldInputProps) => {
  switch (field.kind) {
    case 'stringList':
      return (
        <PillInput
          label={field.label}
          values={toStringList(value)}
          isDisabled={isDisabled}
          maxLength={MAX_RULE_ENTRY_LENGTH}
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
    default: {
      const unhandled: never = field.kind;
      throw new Error(`Unknown field kind: ${unhandled}`);
    }
  }
};
