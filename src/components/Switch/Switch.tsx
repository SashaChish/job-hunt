import './switch.css';

interface SwitchProps {
  label: string;
  isOn: boolean;
  isDisabled: boolean;
  onChange: (isOn: boolean) => void;
}

export const Switch = ({ label, isOn, isDisabled, onChange }: SwitchProps) => (
  <button
    type="button"
    className="switch"
    role="switch"
    aria-checked={isOn}
    aria-label={label}
    disabled={isDisabled}
    onClick={() => onChange(!isOn)}
  >
    <span className="switch-knob" aria-hidden="true" />
  </button>
);
