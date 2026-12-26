import { useState, type ChangeEvent, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { Checkbox } from '@/components/Checkbox/Checkbox';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import { saveSchedule } from '@/core/requests/saveSchedule';
import type { ScheduleState } from '@/core/schemas/runSchema';
import { describeError } from '@/core/utils/errors';
import { useAppStore } from '@/core/state';
import { useUnsavedChangesGuard } from '@/features/settings/hooks/useUnsavedChangesGuard';
import '@/features/settings/styles/settings-board.css';

interface ScheduleControlProps {
  initialSchedule: ScheduleState;
}

const describeSchedule = ({ isEnabled, time, timeZone }: ScheduleState): string =>
  isEnabled
    ? `On. The dashboard starts the shortlist every day at ${time}, ${timeZone} time.`
    : 'Off. The shortlist runs only when it is started from here.';

/** Sets when the dashboard starts the daily run. */
export const ScheduleControl = ({ initialSchedule }: ScheduleControlProps) => {
  const [schedule, setSchedule] = useState<ScheduleState>(initialSchedule);
  const [isEnabled, setIsEnabled] = useState(initialSchedule.isEnabled);
  const [time, setTime] = useState(initialSchedule.time);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const showNotice = useAppStore((state) => state.showNotice);
  const dismissNotice = useAppStore((state) => state.dismissNotice);

  const isChanged = isEnabled !== schedule.isEnabled || time !== schedule.time;
  const canSave = isChanged && !isSaving;

  useUnsavedChangesGuard(isChanged);

  const handleEnabledChange = (isChecked: boolean): void => {
    setIsEnabled(isChecked);
    dismissNotice();
  };

  const handleTimeChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setTime(event.target.value);
    dismissNotice();
  };

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!canSave) return;
    setIsSaving(true);
    setErrorMessage('');
    try {
      const stored = await saveSchedule({ isEnabled, time });
      setSchedule(stored);
      setIsEnabled(stored.isEnabled);
      setTime(stored.time);
      showNotice({ kind: 'success', title: 'Schedule saved', text: describeSchedule(stored) });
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
          <Checkbox
            label="Run every day at"
            isChecked={isEnabled}
            isDisabled={isSaving}
            onChange={handleEnabledChange}
          />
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
        The dashboard must be running at that time. If it was not, the run starts when it is back.
      </p>
      <SaveMessage text={errorMessage} />
    </section>
  );
};
