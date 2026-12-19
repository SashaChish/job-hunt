import type { Status } from '@/core/constants/applicationStatuses';

/** What the applications table shows about one listed role. */
export interface ApplicationItem {
  key: string;
  title: string;
  company: string;
  links: readonly (readonly [string, string])[];
  foundOn: string;
}

/** The roles in one status. */
export interface StatusGroup {
  status: Status;
  label: string;
  items: ApplicationItem[];
}
