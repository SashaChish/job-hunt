import type { BoardName } from '@/core/constants/boards';
import { ROUTES } from '@/core/constants/routes';
import { Switch } from '@/components/Switch/Switch';
import type { BoardRow } from '@/features/settings/types';
import '@/features/settings/styles/settings-list.css';

interface BoardsListProps {
  boards: readonly BoardRow[];
  /** The key of the board whose settings are open. */
  openKey: string | null;
  /** Whether the address of the page names the open board. Without it the first board is open, as on /settings/boards. */
  isItemAddress: boolean;
  isDisabled: boolean;
  /** The key of the board whose form holds changes that are not saved. Its switch stays off, since switching it off would drop them. */
  unsavedKey: string | null;
  onSwitch: (name: BoardName, isOn: boolean) => void;
}

/** Every board, one row each: its switch, and as a link to its settings its name and what it is asked for. */
export const BoardsList = ({
  boards,
  openKey,
  isItemAddress,
  isDisabled,
  unsavedKey,
  onSwitch,
}: BoardsListProps) => {
  const enabledCount = boards.filter(({ isOn }) => isOn).length;

  return (
    <ul className="settings-list">
      {boards.map(({ key, name, isOn, summary }) => {
        const isLastOn = isOn && enabledCount === 1;
        const hasUnsavedChanges = key === unsavedKey;
        return (
          <li key={key} data-off={isOn ? undefined : ''}>
            <span className="settings-list-control">
              <Switch
                label={`Read ${name}`}
                isOn={isOn}
                isDisabled={isDisabled || isLastOn || hasUnsavedChanges}
                onChange={(next) => onSwitch(name, next)}
              />
            </span>
            <a
              className="settings-list-link"
              href={ROUTES.settingsBoard(key)}
              aria-current={key === openKey ? (isItemAddress ? 'page' : 'true') : undefined}
            >
              <span className="settings-list-title">{name}</span>
              <span className="settings-list-note">{summary}</span>
              {hasUnsavedChanges && (
                <span className="settings-list-note">
                  Save or discard the changes to switch this board off.
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
};
