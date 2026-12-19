import { describe, expect, it } from 'vitest';
import { bearsToken } from './bearerToken';

describe('bearsToken', () => {
  it('is true only for the token after the word Bearer', () => {
    expect(bearsToken('Bearer s3cret', 's3cret')).toBe(true);
    expect(bearsToken('Bearer s3cret ', 's3cret')).toBe(false);
    expect(bearsToken('bearer s3cret', 's3cret')).toBe(false);
    expect(bearsToken('Basic s3cret', 's3cret')).toBe(false);
    expect(bearsToken('s3cret', 's3cret')).toBe(false);
    expect(bearsToken(null, 's3cret')).toBe(false);
  });

  it('is false when the token differs, by its content or by its length', () => {
    expect(bearsToken('Bearer s3cres', 's3cret')).toBe(false);
    expect(bearsToken('Bearer s3cret-longer', 's3cret')).toBe(false);
    expect(bearsToken('Bearer ', '')).toBe(false);
  });

  it('is false when the dashboard has no token', () => {
    expect(bearsToken('Bearer s3cret', undefined)).toBe(false);
    expect(bearsToken('Bearer ', '')).toBe(false);
    expect(bearsToken(null, undefined)).toBe(false);
  });
});
