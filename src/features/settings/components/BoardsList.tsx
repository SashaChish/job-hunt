import type { BoardName } from '@/core/constants/boards';
import { ROUTES } from '@/core/constants/routes';
import { Switch } from '@/components/Switch/Switch';
import type { BoardGroup } from '@/features/settings/types';
import '@/features/settings/styles/settings-list.css';

interface BoardsListProps {
  groups: readonly BoardGroup[];
  openKey: string | null;
  isItemAddress: boolean;
  isDisabled: boolean;
  onSwitch: (name: BoardName, isOn: boolean) => void;
}

export const BoardsList = ({
  groups,
  openKey,
  isItemAddress,
  isDisabled,
  onSwitch,
}: BoardsListProps) => {
  const enabledCount = groups.flatMap(({ boards }) => boards).filter(({ isOn }) => isOn).length;

  return (
    <div className="settings-list-groups">
      {groups.map(({ id, title, note, boards }) => (
        <section key={id} className="settings-list-group" aria-labelledby={`board-group-${id}`}>
          <h2 className="settings-list-heading" id={`board-group-${id}`}>
            {title}
          </h2>
          <p className="settings-list-group-note">{note}</p>
          <ul className="settings-list">
            {boards.map(({ key, name, isOn, summary }) => {
              const isLastOn = isOn && enabledCount === 1;
              return (
                <li key={key} data-off={isOn ? undefined : ''}>
                  <span className="settings-list-control">
                    <Switch
                      label={`Read ${name}`}
                      isOn={isOn}
                      isDisabled={isDisabled || isLastOn}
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
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
};
