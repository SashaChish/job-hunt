import { createHash, timingSafeEqual } from 'node:crypto';

const BEARER_PREFIX = 'Bearer ';
const digest = (text: string): Buffer => createHash('sha256').update(text).digest();

/**
 * Whether an Authorization header carries the token. Both are hashed first, so the comparison takes the same time
 * whatever is different: the content, or the length.
 */
export const bearsToken = (authorization: string | null, token: string | undefined): boolean =>
  token !== undefined &&
  token !== '' &&
  authorization !== null &&
  authorization.startsWith(BEARER_PREFIX) &&
  timingSafeEqual(digest(authorization.slice(BEARER_PREFIX.length)), digest(token));
