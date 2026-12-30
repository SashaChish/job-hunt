import { useState, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { Card } from '@/components/Card/Card';
import { Checkbox } from '@/components/Checkbox/Checkbox';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import { TimeField } from '@/components/TimeField/TimeField';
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
    : 'Off. The shortlist runs only when it is started from the Dashboard.';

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

  const handleTimeChange = (nextTime: string): void => {
    setTime(nextTime);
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
    <Card title="Daily schedule" className="settings-board">
      <form className="settings-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="settings-run">
          <Checkbox
            label="Run every day at"
            isChecked={isEnabled}
            isDisabled={isSaving}
            onChange={handleEnabledChange}
          />
          <TimeField
            label="Time of the daily run"
            value={time}
            isDisabled={!isEnabled || isSaving}
            onChange={handleTimeChange}
          />
          <Button type="submit" isDisabled={!canSave}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
      <p className="section-note">{describeSchedule(schedule)}</p>
      <p className="section-note">
        The dashboard must be running at that time, and the Mac awake. If not, the run starts once
        the dashboard is back and the Mac has been awake for three minutes.
      </p>
      <SaveMessage text={errorMessage} />
    </Card>
  );
};
