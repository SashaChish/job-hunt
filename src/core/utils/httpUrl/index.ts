const WEB_PROTOCOLS: readonly string[] = ['http:', 'https:'];

/** Whether the text is a web address, the only kind a link to a job ad may open: never javascript:, data: or a path. */
export const isHttpUrl = (text: string | null | undefined): text is string => {
  if (text === null || text === undefined || !URL.canParse(text)) return false;
  return WEB_PROTOCOLS.includes(new URL(text).protocol);
};
