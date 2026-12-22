import { useId } from 'react';
import './select-field.css';

interface SelectOption {
  readonly value: string;
  readonly label: string;
}

interface SelectFieldProps {
  label: string;
  options: readonly SelectOption[];
  value: string;
  /** The first option, shown while nothing is chosen. */
  placeholder?: string;
  isDisabled: boolean;
  onChange: (value: string) => void;
}

/**
 * Chooses one of a fixed set of options. A value the options do not hold is shown as the placeholder, so the form
 * does not look right while the schema will refuse it.
 */
export const SelectField = ({
  label,
  options,
  value,
  placeholder,
  isDisabled,
  onChange,
}: SelectFieldProps) => {
  const labelId = useId();
  const isKnown = options.some(({ value: option }) => option === value);

  return (
    <div className="field">
      <label className="field-label" htmlFor={labelId}>
        {label}
      </label>
      <select
        className="select select-field-input"
        id={labelId}
        value={isKnown ? value : ''}
        disabled={isDisabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {!isKnown && (
          <option value="" disabled>
            {placeholder ?? 'Choose one'}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
};
