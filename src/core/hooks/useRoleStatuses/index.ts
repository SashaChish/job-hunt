import { useRef, useState } from 'react';
import type { Status } from '@/core/constants/statuses';
import { saveStatus } from '@/core/requests/saveStatus';
import { statusSince } from '@/core/domain/followUp';
import type { RoleStatus, RoleStatuses, RoleStatusChange } from '@/core/schemas/roleStatus';

const NOT_SAVED_MESSAGE = 'The change was not saved. Try again.';

interface PendingChange {
  key: string;
  change: Omit<RoleStatusChange, 'key'>;
  previous: RoleStatus | undefined;
  optimistic: RoleStatus | null;
}

export interface RoleStatusesEditor {
  roleStatuses: RoleStatuses;
  savingKeys: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
  changeStatus: (key: string, status: Status | null) => Promise<boolean>;
  changeNote: (key: string, note: string) => Promise<boolean>;
}

const withoutKey = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));

const withEntry = (
  roleStatuses: RoleStatuses,
  key: string,
  roleStatus: RoleStatus | null,
): RoleStatuses =>
  roleStatus === null ? withoutKey(roleStatuses, key) : { ...roleStatuses, [key]: roleStatus };

const entryOf = (
  status: Status | null,
  note: string,
  since: string | undefined,
  updated: string,
): RoleStatus | null => {
  if (status === null && note === '') return null;
  return { status, note, ...(status === null || since === undefined ? {} : { since }), updated };
};

export const withStatus = (
  previous: RoleStatus | undefined,
  status: Status | null,
  now: string,
): RoleStatus | null =>
  entryOf(
    status,
    previous?.note ?? '',
    previous !== undefined && previous.status === status ? statusSince(previous) : now,
    now,
  );

export const withNote = (
  previous: RoleStatus | undefined,
  note: string,
  now: string,
): RoleStatus | null =>
  entryOf(previous?.status ?? null, note, previous === undefined ? undefined : previous.since, now);

export const takeBack = (
  current: RoleStatuses,
  key: string,
  optimistic: RoleStatus | null,
  previous: RoleStatus | undefined,
): RoleStatuses =>
  (current[key] ?? null) === optimistic ? withEntry(current, key, previous ?? null) : current;

/**
 * The changes of one role are sent one after another, so the server stores them in the order they
 * were made.
 */
export const useRoleStatuses = (initial: RoleStatuses): RoleStatusesEditor => {
  const [roleStatuses, setRoleStatuses] = useState<RoleStatuses>(initial);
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
        setRoleStatuses((current) => takeBack(current, key, optimistic, previous));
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
        setRoleStatuses((current) => withEntry(current, key, result.roleStatus));
      return true;
    } catch (error) {
      return fail(error instanceof Error ? error.message : NOT_SAVED_MESSAGE);
    } finally {
      if (isLatest())
        setSavingKeys((current) => new Set([...current].filter((name) => name !== key)));
    }
  };

  const changeStatus = (key: string, status: Status | null): Promise<boolean> => {
    const previous = roleStatuses[key];
    const optimistic = withStatus(previous, status, new Date().toISOString());
    setRoleStatuses((current) => withEntry(current, key, optimistic));
    return persist({ key, change: { status }, previous, optimistic });
  };

  const changeNote = (key: string, note: string): Promise<boolean> => {
    const previous = roleStatuses[key];
    if (note === (previous?.note ?? '')) return Promise.resolve(true);
    const optimistic = withNote(previous, note, new Date().toISOString());
    setRoleStatuses((current) => withEntry(current, key, optimistic));
    return persist({ key, change: { note }, previous, optimistic });
  };

  return { roleStatuses, savingKeys, errors, changeStatus, changeNote };
};
