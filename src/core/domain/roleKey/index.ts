import type { Identity } from '@/core/schemas/daySchema';

export const roleKey = (identity: Identity): string =>
  [identity.company, identity.tokens.join(' '), identity.levels.join(' ')].join('|');
