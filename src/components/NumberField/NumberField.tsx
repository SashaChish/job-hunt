import './number-field.css';

const toNumberValue = (text: string): number | null => (text === '' ? null : Number(text));

interface NumberFieldProps {
  label: string;
  /** Null while the input is empty. */
  value: number | null;
  min?: number;
  isDisabled: boolean;
  onChange: (value: number | null) => void;
}

export const NumberField = ({ label, value, min, isDisabled, onChange }: NumberFieldProps) => (
  <label className="field">
    <span className="field-label">{label}</span>
    <input
      className="text-input number-field-input"
      type="number"
      min={min}
      value={value ?? ''}
      disabled={isDisabled}
      onChange={(event) => onChange(toNumberValue(event.target.value))}
    />
  </label>
);
