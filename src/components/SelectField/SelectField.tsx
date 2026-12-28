import { Fragment, useId } from 'react';
import './select-field.css';

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  /** Options that follow each other and share one are shown under its name. */
  readonly group?: string;
}

interface OptionGroup {
  readonly label: string | undefined;
  readonly options: readonly SelectOption[];
}

interface SelectFieldProps {
  label: string;
  options: readonly SelectOption[];
  value: string;
  placeholder?: string;
  isDisabled: boolean;
  onChange: (value: string) => void;
}

const toGroups = (options: readonly SelectOption[]): readonly OptionGroup[] =>
  options.reduce<readonly OptionGroup[]>((groups, option) => {
    const last = groups.at(-1);
    if (last !== undefined && last.label === option.group)
      return [...groups.slice(0, -1), { ...last, options: [...last.options, option] }];
    return [...groups, { label: option.group, options: [option] }];
  }, []);

const toOptionElements = (options: readonly SelectOption[]) =>
  options.map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ));

/**
 * A value the options do not hold is shown as the placeholder, so the form does not look right
 * while the schema will refuse it.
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
        {toGroups(options).map((group, index) =>
          group.label === undefined ? (
            <Fragment key={index}>{toOptionElements(group.options)}</Fragment>
          ) : (
            <optgroup key={group.label} label={group.label}>
              {toOptionElements(group.options)}
            </optgroup>
          ),
        )}
      </select>
    </div>
  );
};
