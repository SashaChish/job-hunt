import type { Status } from '@/core/constants/applicationStatuses';

export interface ApplicationItem {
  key: string;
  title: string;
  company: string;
  links: readonly (readonly [string, string])[];
  foundOn: string;
}

export interface StatusGroup {
  status: Status;
  label: string;
  items: ApplicationItem[];
}
