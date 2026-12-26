import { useId } from 'react';
import { toggleChoice, withheldChoices, type Choice } from './chipValues';
import './chip-group.css';

export type { Choice };

interface ChipGroupProps {
  label: string;
  options: readonly Choice[];
  /** The options that are on. A value that is not among the options is shown as it is stored and stays until its chip is switched off. */
  values: readonly string[];
  isDisabled: boolean;
  onChange: (values: string[]) => void;
}

/** Ticks several of a fixed set of options, one chip each and in the order of the options. A chip that is on carries a tick, so the state is not shown by colour alone. */
export const ChipGroup = ({ label, options, values, isDisabled, onChange }: ChipGroupProps) => {
  const labelId = useId();
  const ticked = new Set(values);

  const handleToggle = (value: string): void => onChange(toggleChoice(options, values, value));

  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div className="chip-group-options" role="group" aria-labelledby={labelId}>
        {[...options, ...withheldChoices(options, values)].map((option) => {
          const isTicked = ticked.has(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className="chip-group-option"
              aria-pressed={isTicked}
              disabled={isDisabled}
              onClick={() => handleToggle(option.value)}
            >
              {isTicked && (
                <svg
                  className="chip-group-tick"
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                >
                  <path
                    d="M2.5 6.2l2.3 2.3 4.7-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
