import { CLOSED_STATUSES, getStatusLabel, PIPELINE_STATUSES, type Status } from '@/core/constants/applicationStatuses';
import { statusSince } from '@/core/domain/followUp';
import type { Applications } from '@/core/schemas/applicationSchema';
import type { ApplicationItem } from './applicationItems';

export const statusGroupId = (status: Status): string => `status-${status}`;

export interface StatusGroup {
  status: Status;
  label: string;
  items: ApplicationItem[];
}

const isOpen = ({ status }: StatusGroup): boolean => PIPELINE_STATUSES.includes(status);

/** The roles in one status, the one that has waited longest first. */
const groupItems = (items: readonly ApplicationItem[], applications: Applications, status: Status): ApplicationItem[] =>
  items
    .flatMap((item) => {
      const application = applications[item.key];
      return application?.status === status ? [{ item, since: statusSince(application) }] : [];
    })
    .toSorted((first, second) => first.since.localeCompare(second.since))
    .map(({ item }) => item);

const toStatusGroups = (items: readonly ApplicationItem[], applications: Applications): StatusGroup[] =>
  [...PIPELINE_STATUSES, ...CLOSED_STATUSES]
    .map((status) => ({ status, label: getStatusLabel(status), items: groupItems(items, applications, status) }))
    .filter((group) => group.items.length > 0);

export const splitByState = (items: readonly ApplicationItem[], applications: Applications): { open: StatusGroup[]; closed: StatusGroup[] } => {
  const groups = toStatusGroups(items, applications);
  return { open: groups.filter(isOpen), closed: groups.filter((group) => !isOpen(group)) };
};
