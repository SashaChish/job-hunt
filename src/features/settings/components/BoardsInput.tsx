import { Checkbox } from '@/components/Checkbox/Checkbox';
import { BOARD_NAMES, type BoardName } from '@/core/constants/boards';

interface BoardsInputProps {
  label: string;
  disabledBoards: readonly string[];
  isDisabled: boolean;
  onChange: (disabledBoards: string[]) => void;
}

/** A checkbox per board, checked while the board is read. The last board that is on cannot be switched off. */
export const BoardsInput = ({ label, disabledBoards, isDisabled, onChange }: BoardsInputProps) => {
  const enabledCount = BOARD_NAMES.length - disabledBoards.length;

  const handleChange = (board: BoardName, isOn: boolean): void => {
    onChange(isOn ? disabledBoards.filter((name) => name !== board) : [...disabledBoards, board]);
  };

  return (
    <fieldset className="field" disabled={isDisabled}>
      <legend className="field-label">{label}</legend>
      <div className="settings-board-options">
        {BOARD_NAMES.map((board) => {
          const isOn = !disabledBoards.includes(board);
          return (
            <Checkbox
              key={board}
              label={board}
              isChecked={isOn}
              isDisabled={isOn && enabledCount === 1}
              onChange={(isChecked) => handleChange(board, isChecked)}
            />
          );
        })}
      </div>
    </fieldset>
  );
};
