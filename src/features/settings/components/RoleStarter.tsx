import { SelectField } from '@/components/SelectField/SelectField';
import { ROLE_PRESETS, rolePresetOf, type RolePreset } from '@/core/constants/rolePresets';
import type { SectionStarter } from '@/core/schemas/ruleSections';

interface RoleStarterProps {
  starter: SectionStarter;
  isDisabled: boolean;
  onStart: (preset: RolePreset) => void;
}

const PRESET_OPTIONS = ROLE_PRESETS.map(({ id, label }) => ({ value: id, label }));

/**
 * "Start from a role family" of the Role section. It holds no value of its own: choosing a family fills the titles and
 * the skills of the draft, and the picker is blank again.
 */
export const RoleStarter = ({ starter, isDisabled, onStart }: RoleStarterProps) => {
  const handleChoose = (id: string): void => {
    const preset = rolePresetOf(id);
    if (preset !== undefined) onStart(preset);
  };

  return (
    <div className="field">
      <SelectField
        label={starter.label}
        options={PRESET_OPTIONS}
        value=""
        placeholder="Choose a role family"
        isDisabled={isDisabled}
        onChange={handleChoose}
      />
      <p className="section-note">{starter.note}</p>
    </div>
  );
};
