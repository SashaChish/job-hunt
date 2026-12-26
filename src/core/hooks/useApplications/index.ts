import { useRef, useState } from 'react';
import type { Status } from '@/core/constants/applicationStatuses';
import { saveStatus } from '@/core/requests/saveStatus';
import { statusSince } from '@/core/domain/followUp';
import type { Application, Applications, StatusChange } from '@/core/schemas/applicationSchema';

const NOT_SAVED_MESSAGE = 'The status was not saved. Try again.';

interface PendingChange {
  key: string;
  change: Omit<StatusChange, 'key'>;
  previous: Application | undefined;
  optimistic: Application | null;
}

export interface ApplicationsEditor {
  applications: Applications;
  /** The role keys whose change is being saved. */
  savingKeys: ReadonlySet<string>;
  /** Why the last change of a role was not saved, by role key; a role whose change was saved has none. */
  errors: Readonly<Record<string, string>>;
  /** Resolves to true when the server stored the change. */
  changeStatus: (key: string, status: Status | null) => Promise<boolean>;
  /** Resolves to true when the server stored the change; does nothing when the note is unchanged. */
  changeNote: (key: string, note: string) => Promise<boolean>;
}

const withoutKey = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));

const withEntry = (
  applications: Applications,
  key: string,
  application: Application | null,
): Applications =>
  application === null ? withoutKey(applications, key) : { ...applications, [key]: application };

/** An entry with this status and note; null for neither, which is a role without an entry. */
const entryOf = (
  status: Status | null,
  note: string,
  since: string | undefined,
  updated: string,
): Application | null => {
  if (status === null && note === '') return null;
  return { status, note, ...(status === null || since === undefined ? {} : { since }), updated };
};

/** What a role shows while its new status is saved: its note stays, and the status is dated anew when it changes. */
export const withStatus = (
  previous: Application | undefined,
  status: Status | null,
  now: string,
): Application | null =>
  entryOf(
    status,
    previous?.note ?? '',
    previous !== undefined && previous.status === status ? statusSince(previous) : now,
    now,
  );

/** What a role shows while its new note is saved: its status and the date of it stay. */
export const withNote = (
  previous: Application | undefined,
  note: string,
  now: string,
): Application | null =>
  entryOf(previous?.status ?? null, note, previous === undefined ? undefined : previous.since, now);

/** The entries after a change was not saved: it is taken back only while it is still on screen, so a newer one stays. */
export const takeBack = (
  current: Applications,
  key: string,
  optimistic: Application | null,
  previous: Application | undefined,
): Applications =>
  (current[key] ?? null) === optimistic ? withEntry(current, key, previous ?? null) : current;

/**
 * Edits the status and note of roles and saves every change, showing it before the server answers. The changes of one
 * role are sent one after another, so the server stores them in the order they were made.
 */
export const useApplications = (initial: Applications): ApplicationsEditor => {
  const [applications, setApplications] = useState<Applications>(initial);
  const [savingKeys, setSavingKeys] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const requestCounter = useRef(0);
  const latestRequest = useRef(new Map<string, number>());
  const queues = useRef(new Map<string, Promise<unknown>>());

  const persist = async ({
    key,
    change,
    previous,
    optimistic,
  }: PendingChange): Promise<boolean> => {
    requestCounter.current += 1;
    const requestId = requestCounter.current;
    latestRequest.current.set(key, requestId);
    const isLatest = (): boolean => latestRequest.current.get(key) === requestId;
    setSavingKeys((current) => new Set(current).add(key));
    setErrors((current) => withoutKey(current, key));
    const fail = (message: string): false => {
      if (isLatest()) {
        setErrors((current) => ({ ...current, [key]: message }));
        setApplications((current) => takeBack(current, key, optimistic, previous));
      }
      return false;
    };
    const request = (queues.current.get(key) ?? Promise.resolve()).then(() =>
      saveStatus({ key, ...change }),
    );
    queues.current.set(
      key,
      request.catch(() => undefined),
    );
    try {
      const result = await request;
      if (result.kind === 'refused') return fail(result.message);
      // An answer that cannot be read still means the change was stored, so the screen keeps what was sent.
      if (result.kind === 'saved' && isLatest())
        setApplications((current) => withEntry(current, key, result.application));
      return true;
    } catch (error) {
      return fail(error instanceof Error ? error.message : NOT_SAVED_MESSAGE);
    } finally {
      if (isLatest())
        setSavingKeys((current) => new Set([...current].filter((name) => name !== key)));
    }
  };

  const changeStatus = (key: string, status: Status | null): Promise<boolean> => {
    const previous = applications[key];
    const optimistic = withStatus(previous, status, new Date().toISOString());
    setApplications((current) => withEntry(current, key, optimistic));
    return persist({ key, change: { status }, previous, optimistic });
  };

  const changeNote = (key: string, note: string): Promise<boolean> => {
    const previous = applications[key];
    if (note === (previous?.note ?? '')) return Promise.resolve(true);
    const optimistic = withNote(previous, note, new Date().toISOString());
    setApplications((current) => withEntry(current, key, optimistic));
    return persist({ key, change: { note }, previous, optimistic });
  };

  return { applications, savingKeys, errors, changeStatus, changeNote };
};
