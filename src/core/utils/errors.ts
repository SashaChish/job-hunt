import { z } from 'zod';

const UNKNOWN_ERROR_TEXT = 'unknown error';

/** The first line of an error message, for a reader who only needs the cause. */
export const describeError = (error: unknown): string =>
  error instanceof Error ? error.message.split('\n')[0] || UNKNOWN_ERROR_TEXT : UNKNOWN_ERROR_TEXT;

/** The first problem Zod found in a value, as "key: message" for the reader. */
export const describeIssue = (error: z.ZodError): string => {
  const issue = error.issues[0];
  if (issue === undefined) return 'not in the expected shape';
  const key = issue.path.map(String).join('.');
  return key === '' ? issue.message : `${key}: ${issue.message}`;
};

/** What is wrong with a value that was not in the expected shape: the first problem Zod found, or the first line of another error. */
export const describeProblem = (error: unknown): string => (error instanceof z.ZodError ? describeIssue(error) : describeError(error));
