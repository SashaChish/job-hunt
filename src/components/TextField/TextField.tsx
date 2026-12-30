interface TextFieldProps {
  label: string;
  value: string;
  type?: 'text' | 'search';
  placeholder?: string;
  isDisabled: boolean;
  onChange: (value: string) => void;
}

export const TextField = ({
  label,
  value,
  type = 'text',
  placeholder,
  isDisabled,
  onChange,
}: TextFieldProps) => (
  <label className="field">
    <span className="field-label">{label}</span>
    <input
      className="text-input"
      type={type}
      placeholder={placeholder}
      value={value}
      disabled={isDisabled}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);
