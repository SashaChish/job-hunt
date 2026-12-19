interface TextFieldProps {
  label: string;
  value: string;
  isDisabled: boolean;
  onChange: (value: string) => void;
}

export const TextField = ({ label, value, isDisabled, onChange }: TextFieldProps) => (
  <label className="field">
    <span className="field-label">{label}</span>
    <input
      className="text-input"
      type="text"
      value={value}
      disabled={isDisabled}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);
