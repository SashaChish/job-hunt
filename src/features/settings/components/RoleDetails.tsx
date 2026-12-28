import { useRef, useState } from 'react';
import { Button } from '@/components/Button/Button';
import { TextField } from '@/components/TextField/TextField';
import { isChangedFamily } from '@/core/domain/rolePresets';
import type { RoleOnScreen } from '@/features/settings/hooks/useRoleDraft';
import '@/features/settings/styles/settings-role.css';

interface RoleDetailsProps {
  onScreen: RoleOnScreen;
  name: string;
  /** A save or a removal is going on. */
  isBusy: boolean;
  /** The form has unsaved changes too: an action on the role now would drop or cross them. */
  isBlocked: boolean;
  onNameChange: (name: string) => void;
  onResetFamily: () => void;
  onRemove: () => void;
}

export const RoleDetails = ({
  onScreen,
  name,
  isBusy,
  isBlocked,
  onNameChange,
  onResetFamily,
  onRemove,
}: RoleDetailsProps) => {
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const removalRef = useRef<HTMLDivElement>(null);
  const showsName = onScreen.kind === 'own' || onScreen.kind === 'new';

  const handleAskRemoval = (): void => setIsConfirmingRemoval(true);
  // Keep leaves the page with the question, so the focus goes back to the button that asked it.
  const handleKeep = (): void => {
    setIsConfirmingRemoval(false);
    removalRef.current?.querySelector('button')?.focus();
  };

  return (
    <>
      {showsName && (
        <TextField
          label="Name of the role"
          value={name}
          isDisabled={isBusy}
          onChange={onNameChange}
        />
      )}
      {onScreen.kind === 'family' && isChangedFamily(onScreen) && (
        <div className="role-details-actions">
          <Button type="button" variant="quiet" isDisabled={isBlocked} onClick={onResetFamily}>
            Back to the family’s original lists
          </Button>
        </div>
      )}
      {onScreen.kind === 'own' && (
        <div className="role-details-removal" ref={removalRef}>
          {isConfirmingRemoval && (
            <p className="role-details-confirm" role="status">
              Delete “{onScreen.label}”? Its lists are lost; a run keeps the lists on screen.
            </p>
          )}
          {/* The button that asks is the one that deletes, so the focus stays on it. */}
          <Button
            type="button"
            variant={isConfirmingRemoval ? 'default' : 'quiet'}
            isDisabled={isBlocked}
            onClick={isConfirmingRemoval ? onRemove : handleAskRemoval}
          >
            {isConfirmingRemoval ? 'Delete' : 'Delete this role'}
          </Button>
          {isConfirmingRemoval && (
            <Button type="button" variant="quiet" isDisabled={isBusy} onClick={handleKeep}>
              Keep
            </Button>
          )}
        </div>
      )}
    </>
  );
};
