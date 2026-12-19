import './checkbox.css';

interface CheckboxProps {
  label: string;
  isChecked: boolean;
  isDisabled: boolean;
  onChange: (isChecked: boolean) => void;
}

export const Checkbox = ({ label, isChecked, isDisabled, onChange }: CheckboxProps) => (
  <label className="checkbox">
    <input
      type="checkbox"
      checked={isChecked}
      disabled={isDisabled}
      onChange={(event) => onChange(event.target.checked)}
    />
    <span>{label}</span>
  </label>
);
