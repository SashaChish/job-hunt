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

/** Statuses a role moves through while it is still open. */
export const PIPELINE_STATUSES: readonly Status[] = [
  'saved',
  'applied',
  'reply',
  'interview',
  'offer',
];
/** Statuses that close a role: the company said no, or Alex did. */
export const CLOSED_STATUSES: readonly Status[] = ['rejected', 'not-interested'];

const STATUS_LABELS: Record<Status, string> = {
  saved: 'Saved',
  applied: 'Applied',
  reply: 'Reply',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  'not-interested': 'Not interested',
};

export const getStatusLabel = (status: Status): string => STATUS_LABELS[status];

export const isStatus = (value: unknown): value is Status =>
  STATUSES.some((status) => status === value);
