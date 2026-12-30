export const STATUSES = [
  'saved',
  'applied',
  'reply',
  'interview',
  'offer',
  'rejected',
  'not-interested',
] as const;
export type Status = (typeof STATUSES)[number];

export const PIPELINE_STATUSES: readonly Status[] = [
  'saved',
  'applied',
  'reply',
  'interview',
  'offer',
];

const STATUS_LABELS: Record<Status, string> = {
  saved: 'Saved',
  applied: 'Applied',
  reply: 'Reply',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  'not-interested': 'Not interested',
};

export const NO_STATUS_LABEL = 'Not set';

export const getStatusLabel = (status: Status): string => STATUS_LABELS[status];

export const statusFieldLabel = (roleTitle: string): string => `Status of ${roleTitle}`;

export const noteFieldLabel = (roleTitle: string): string => `Note on ${roleTitle}`;

export const isStatus = (value: unknown): value is Status =>
  STATUSES.some((status) => status === value);
