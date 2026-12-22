import { useId } from 'react';
import { Checkbox } from '@/components/Checkbox/Checkbox';
import './choice-list.css';

export interface Choice {
  readonly value: string;
  readonly label: string;
}

interface ChoiceListProps {
  label: string;
  options: readonly Choice[];
  /** The options that are ticked. What is not among the options is not shown and is dropped on the next change. */
  values: readonly string[];
  isDisabled: boolean;
  onChange: (values: string[]) => void;
}

/** Ticks several of a fixed set of options, kept in the order of the options. */
export const ChoiceList = ({ label, options, values, isDisabled, onChange }: ChoiceListProps) => {
  const labelId = useId();
  const ticked = new Set(values);

  const handleToggle = (value: string, isChecked: boolean): void => {
    const next = new Set(ticked);
    if (isChecked) next.add(value);
    else next.delete(value);
    onChange(
      options.filter(({ value: option }) => next.has(option)).map(({ value: option }) => option),
    );
  };

  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div className="choice-list-options" role="group" aria-labelledby={labelId}>
        {options.map((option) => (
          <Checkbox
            key={option.value}
            label={option.label}
            isChecked={ticked.has(option.value)}
            isDisabled={isDisabled}
            onChange={(isChecked) => handleToggle(option.value, isChecked)}
          />
        ))}
      </div>
    </div>
  );
};
