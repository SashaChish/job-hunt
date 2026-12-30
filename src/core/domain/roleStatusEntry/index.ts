import type { Status } from '@/core/constants/statuses';
import { statusSince } from '@/core/domain/followUp';
import type { RoleStatus, RoleStatuses } from '@/core/schemas/roleStatus';

export interface RoleStatusesView {
  roleStatuses: RoleStatuses;
  savingKeys: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
}

export interface RoleEditorView {
  roleStatus: RoleStatus | undefined;
  isSaving: boolean;
  errorMessage: string;
}

export const roleEditorView = (
  { roleStatuses, savingKeys, errors }: RoleStatusesView,
  key: string,
): RoleEditorView => ({
  roleStatus: roleStatuses[key],
  isSaving: savingKeys.has(key),
  errorMessage: errors[key] ?? '',
});

export const withoutKey = <T>(
  record: Readonly<Record<string, T>>,
  key: string,
): Record<string, T> => Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));

export const withEntry = (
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
