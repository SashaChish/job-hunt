import type { Identity } from '@/core/schemas/daySchema';

/** One role found on several boards or days gets the same key. */
export const roleKey = (identity: Identity): string =>
  [identity.company, identity.tokens.join(' '), identity.levels.join(' ')].join('|');
