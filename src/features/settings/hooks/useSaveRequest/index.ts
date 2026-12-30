import { useState } from 'react';
import { useAppStore } from '@/core/state';
import { describeError } from '@/core/utils/errors';

export type SaveOutcome<Value> = { isSaved: true; value: Value } | { isSaved: false };

export interface SaveRequest {
  isSaving: boolean;
  errorMessage: string;
  showError: (message: string) => void;
  clearError: () => void;
  save: <Value>(request: () => Promise<Value>) => Promise<SaveOutcome<Value>>;
}

export const useSaveRequest = (): SaveRequest => {
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const dismissNotice = useAppStore((state) => state.dismissNotice);

  const clearError = (): void => setErrorMessage('');

  const save = async <Value>(request: () => Promise<Value>): Promise<SaveOutcome<Value>> => {
    setIsSaving(true);
    setErrorMessage('');
    dismissNotice();
    try {
      return { isSaved: true, value: await request() };
    } catch (error) {
      setErrorMessage(describeError(error));
      return { isSaved: false };
    } finally {
      setIsSaving(false);
    }
  };

  return { isSaving, errorMessage, showError: setErrorMessage, clearError, save };
};
