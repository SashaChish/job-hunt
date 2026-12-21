import './switch.css';

interface SwitchProps {
  /** The name of what the switch turns on, for a screen reader. The text beside the switch is its label on the screen. */
  label: string;
  isOn: boolean;
  isDisabled: boolean;
  onChange: (isOn: boolean) => void;
}

/** An on/off switch outside a form. It stands for a setting that changes at once, never one saved with a Save button. */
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
