const DEV_PORT = 4321;

declare global {
  var jobhuntServerOrigin: string | undefined;
}

/**
 * Notes the address a request of this machine reached the dashboard on, which is where a scheduled run reports back:
 * the port the server took, even when it is not the one it was asked for. It is kept on globalThis, so a reload of the
 * dev server keeps it for the scheduler that started before the reload.
 */
export const noteServerOrigin = (origin: string): void => {
  globalThis.jobhuntServerOrigin = origin;
};

/** Where the script reaches the dashboard: the address a request came to, else the last one a request reached it on, else the port the built server was given. */
export const serverOrigin = (requestOrigin?: string): string =>
  requestOrigin ??
  globalThis.jobhuntServerOrigin ??
  `http://localhost:${process.env.PORT ?? DEV_PORT}`;
