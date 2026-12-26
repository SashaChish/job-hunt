import { describe, expect, it } from 'vitest';
import { checkNewPair } from './pairEntries';

const lower = (key: string): string => key.toLowerCase();

describe('checkNewPair', () => {
  it('accepts a token and a name, trimmed and with the token formatted', () => {
    expect(checkNewPair(['acme'], ' Stripe ', ' Stripe Inc ', lower)).toEqual({
      kind: 'accepted',
      pair: { key: 'stripe', name: 'Stripe Inc' },
    });
  });

  it('refuses a pair with no token, with no name, or with a token the list holds', () => {
    expect(checkNewPair([], ' ', 'Stripe', lower)).toEqual({
      kind: 'refused',
      note: 'A company needs a token.',
    });
    expect(checkNewPair([], 'stripe', '  ', lower)).toEqual({
      kind: 'refused',
      note: 'A company needs a name.',
    });
    expect(checkNewPair(['stripe'], 'STRIPE', 'Stripe', lower)).toEqual({
      kind: 'refused',
      note: 'stripe is already in the list.',
    });
  });
});
