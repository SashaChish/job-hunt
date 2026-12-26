const DEV_PORT = 4321;

declare global {
  var jobhuntServerOrigin: string | undefined;
}

/**
 * It is kept on globalThis, so a reload of the dev server keeps it for the scheduler that started
 * before the reload.
 */
export const noteServerOrigin = (origin: string): void => {
  globalThis.jobhuntServerOrigin = origin;
};

export const serverOrigin = (requestOrigin?: string): string =>
  requestOrigin ??
  globalThis.jobhuntServerOrigin ??
  `http://localhost:${process.env.PORT ?? DEV_PORT}`;
