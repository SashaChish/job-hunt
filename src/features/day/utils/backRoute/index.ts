import { ROUTES } from '@/core/constants/routes';

export const backRouteOf = (referer: string | null, host: string | null): string => {
  if (referer === null || host === null || !URL.canParse(referer)) return ROUTES.history;
  const { host: refererHost, pathname, search } = new URL(referer);
  if (refererHost !== host || pathname.startsWith(ROUTES.day(''))) return ROUTES.history;
  return `${pathname}${search}`;
};
