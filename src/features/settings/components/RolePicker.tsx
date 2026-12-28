import { Button } from '@/components/Button/Button';
import { SelectField, type SelectOption } from '@/components/SelectField/SelectField';
import type { RoleOnScreen } from '@/features/settings/hooks/useRoleDraft';
import '@/features/settings/styles/settings-role.css';

interface RolePickerProps {
  label: string;
  options: readonly SelectOption[];
  onScreen: RoleOnScreen;
  note: string;
  isChanged: boolean;
  isDisabled: boolean;
  onChoose: (id: string) => void;
  onAdd: () => void;
}

const NONE_PLACEHOLDER = 'No role chosen';
const NEW_PLACEHOLDER = 'A new role, not saved yet';
const CHANGED_NOTE = 'Save or discard the changes to change the role or add one.';

export const RolePicker = ({
  label,
  options,
  onScreen,
  note,
  isChanged,
  isDisabled,
  onChoose,
  onAdd,
}: RolePickerProps) => {
  const value = onScreen.kind === 'none' ? '' : onScreen.id;
  const placeholder = onScreen.kind === 'new' ? NEW_PLACEHOLDER : NONE_PLACEHOLDER;

  return (
    <div className="role-picker">
      <div className="role-picker-row">
        <SelectField
          label={label}
          options={options}
          value={value}
          placeholder={placeholder}
          isDisabled={isDisabled}
          onChange={onChoose}
        />
        <span className="role-picker-add">
          <Button type="button" isDisabled={isDisabled} onClick={onAdd}>
            Add a role
          </Button>
        </span>
      </div>
      <p className="section-note">{isChanged ? CHANGED_NOTE : note}</p>
    </div>
  );
};
