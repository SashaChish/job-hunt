import './time-field.css';

interface TimeFieldProps {
  /** The accessible name of the input: it sits beside other controls that name it, so it shows no text. */
  label: string;
  /** Hours and minutes as HH:MM. */
  value: string;
  isDisabled: boolean;
  onChange: (value: string) => void;
}

export const TimeField = ({ label, value, isDisabled, onChange }: TimeFieldProps) => (
  <input
    className="text-input time-field-input"
    type="time"
    value={value}
    disabled={isDisabled}
    aria-label={label}
    onChange={(event) => onChange(event.target.value)}
  />
);
