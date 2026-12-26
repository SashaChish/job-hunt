import { useId } from 'react';
import './chip-group.css';

export interface Choice {
  readonly value: string;
  readonly label: string;
}

interface ChipGroupProps {
  label: string;
  options: readonly Choice[];
  /** The options that are on. What is not among the options is not shown and is dropped on the next change. */
  values: readonly string[];
  isDisabled: boolean;
  onChange: (values: string[]) => void;
}

/** Ticks several of a fixed set of options, one chip each and in the order of the options. A chip that is on carries a tick, so the state is not shown by colour alone. */
export const ChipGroup = ({ label, options, values, isDisabled, onChange }: ChipGroupProps) => {
  const labelId = useId();
  const ticked = new Set(values);

  const handleToggle = (value: string, wasTicked: boolean): void => {
    const next = new Set(ticked);
    if (wasTicked) next.delete(value);
    else next.add(value);
    onChange(
      options.filter(({ value: option }) => next.has(option)).map(({ value: option }) => option),
    );
  };

  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div className="chip-group-options" role="group" aria-labelledby={labelId}>
        {options.map((option) => {
          const isTicked = ticked.has(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className="chip-group-option"
              aria-pressed={isTicked}
              disabled={isDisabled}
              onClick={() => handleToggle(option.value, isTicked)}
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
