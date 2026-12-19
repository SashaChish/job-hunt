import { useRef, useState } from 'react';
import type { Status } from '@/core/constants/applicationStatuses';
import { saveStatus } from '@/core/requests/saveStatus';
import { statusSince } from '@/core/domain/followUp';
import type { Application, Applications, StatusChange } from '@/core/schemas/applicationSchema';

const SAVE_ERROR_MESSAGE = 'The status was not saved.';

interface PendingChange {
  key: string;
  change: Omit<StatusChange, 'key'>;
  previous: Application | undefined;
  optimistic: Application | null;
}

export interface ApplicationsEditor {
  applications: Applications;
  /** The role key whose change is being saved, if any. */
  savingKey: string | null;
  errorMessage: string;
  /** Resolves to true when the server accepted the change. */
  changeStatus: (key: string, status: Status | null) => Promise<boolean>;
  /** Resolves to true when the server accepted the change; does nothing when the note is unchanged. */
  changeNote: (key: string, note: string) => Promise<boolean>;
}

const withoutEntry = (applications: Applications, key: string): Applications =>
  Object.fromEntries(Object.entries(applications).filter(([name]) => name !== key));

const withEntry = (
  applications: Applications,
  key: string,
  application: Application | null,
): Applications =>
  application === null ? withoutEntry(applications, key) : { ...applications, [key]: application };

/** Edits the status and note of roles and saves every change to disk, showing the change before the server answers. */
export const useApplications = (initial: Applications): ApplicationsEditor => {
  const [applications, setApplications] = useState<Applications>(initial);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const requestCounter = useRef(0);
  const latestRequest = useRef(new Map<string, number>());

  const persist = async ({
    key,
    change,
    previous,
    optimistic,
  }: PendingChange): Promise<boolean> => {
    requestCounter.current += 1;
    const requestId = requestCounter.current;
    latestRequest.current.set(key, requestId);
    setSavingKey(key);
    setErrorMessage('');
    try {
      const saved = await saveStatus({ key, ...change });
      const isSuperseded = latestRequest.current.get(key) !== requestId;
      if (!isSuperseded) setApplications((current) => withEntry(current, key, saved));
      return true;
    } catch {
      const isSuperseded = latestRequest.current.get(key) !== requestId;
      if (!isSuperseded) {
        setErrorMessage(SAVE_ERROR_MESSAGE);
        // Only the change that is still on screen is taken back; a newer one for the same role stays.
        setApplications((current) =>
          current[key] === optimistic ? withEntry(current, key, previous ?? null) : current,
        );
      }
      return false;
    } finally {
      if (latestRequest.current.get(key) === requestId) setSavingKey(null);
    }
  };

  const changeStatus = (key: string, status: Status | null): Promise<boolean> => {
    const previous = applications[key];
    const isSameStatus = previous?.status === status;
    const optimistic =
      status === null
        ? null
        : {
            status,
            note: previous?.note ?? '',
            since: previous && isSameStatus ? statusSince(previous) : new Date().toISOString(),
            updated: new Date().toISOString(),
          };
    setApplications((current) => withEntry(current, key, optimistic));
    return persist({ key, change: { status }, previous, optimistic });
  };

  const changeNote = (key: string, note: string): Promise<boolean> => {
    const previous = applications[key];
    if (note === (previous?.note ?? '')) return Promise.resolve(true);
    const now = new Date().toISOString();
    const optimistic = {
      status: previous?.status ?? 'saved',
      note,
      since: previous ? statusSince(previous) : now,
      updated: now,
    };
    setApplications((current) => withEntry(current, key, optimistic));
    return persist({
      key,
      change: { status: previous?.status ?? 'saved', note },
      previous,
      optimistic,
    });
  };

  return { applications, savingKey, errorMessage, changeStatus, changeNote };
};
