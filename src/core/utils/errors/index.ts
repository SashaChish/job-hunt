import { z } from 'zod';

const UNKNOWN_ERROR_TEXT = 'unknown error';

export const describeError = (error: unknown): string =>
  error instanceof Error ? error.message.split('\n')[0] || UNKNOWN_ERROR_TEXT : UNKNOWN_ERROR_TEXT;

export const describeIssue = (error: z.ZodError): string => {
  const issue = error.issues[0];
  if (issue === undefined) return 'not in the expected shape';
  const key = issue.path.map(String).join('.');
  return key === '' ? issue.message : `${key}: ${issue.message}`;
};

export const describeProblem = (error: unknown): string =>
  error instanceof z.ZodError ? describeIssue(error) : describeError(error);
