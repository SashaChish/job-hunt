const UNKNOWN_ERROR_TEXT = 'unknown error';

/** The first line of an error message, for a reader who only needs the cause. */
export const describeError = (error: unknown): string =>
  error instanceof Error ? error.message.split('\n')[0] || UNKNOWN_ERROR_TEXT : UNKNOWN_ERROR_TEXT;
