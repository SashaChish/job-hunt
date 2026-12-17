import { useCallback, useState, type ChangeEvent, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { Checkbox } from '@/components/Checkbox/Checkbox';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import { Snackbar, type SnackbarMessage } from '@/components/Snackbar/Snackbar';
import { saveSchedule } from '@/core/api/saveSchedule';
import type { ScheduleState } from '@/core/schemas/runSchema';
import { describeError } from '@/core/utils/errors';
import { useUnsavedChangesGuard } from '@/features/settings/hooks/useUnsavedChangesGuard';
import '@/features/settings/styles/settings-board.css';

interface ScheduleControlProps {
  initialSchedule: ScheduleState;
}

const describeSchedule = ({ isEnabled, time }: ScheduleState): string =>
  isEnabled ? `On. macOS runs the shortlist every day at ${time}, also when the dashboard is closed.` : 'Off. The shortlist runs only when it is started from here or by hand.';

/** Sets when macOS starts the daily run. Saving again also loads a schedule that macOS lost. */
export const ScheduleControl = ({ initialSchedule }: ScheduleControlProps) => {
  const [schedule, setSchedule] = useState<ScheduleState>(initialSchedule);
  const [isEnabled, setIsEnabled] = useState(initialSchedule.isEnabled);
  const [time, setTime] = useState(initialSchedule.time);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState<SnackbarMessage | null>(null);
  const dismissNotice = useCallback((): void => setNotice(null), []);

  const isChanged = isEnabled !== schedule.isEnabled || time !== schedule.time;
  const canSave = (isChanged || schedule.problem !== null) && !isSaving;

  useUnsavedChangesGuard(isChanged);

  const handleEnabledChange = (isChecked: boolean): void => {
    setIsEnabled(isChecked);
    setNotice(null);
  };

  const handleTimeChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setTime(event.target.value);
    setNotice(null);
  };

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!canSave) return;
    setIsSaving(true);
    setErrorMessage('');
    try {
      setSchedule(await saveSchedule({ isEnabled, time }));
      setNotice({ text: 'Saved.' });
    } catch (error) {
      setErrorMessage(describeError(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="card settings-board">
      <h2>Daily schedule</h2>
      <form className="settings-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="settings-run">
          <Checkbox label="Run every day at" isChecked={isEnabled} isDisabled={isSaving} onChange={handleEnabledChange} />
          <input
            className="text-input settings-time"
            type="time"
            value={time}
            disabled={!isEnabled || isSaving}
            aria-label="Time of the daily run"
            onChange={handleTimeChange}
          />
          <Button type="submit" isDisabled={!canSave}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
      <p className="section-note">{describeSchedule(schedule)}</p>
      <p className="section-note">
        If the Mac is asleep at that time, the run starts when it wakes. The schedule cannot be changed while a run is going on.
      </p>
      {schedule.problem !== null && <ErrorNotice text={schedule.problem} />}
      <SaveMessage text={errorMessage} />
      <Snackbar message={notice} onDismiss={dismissNotice} />
    </section>
  );
};
