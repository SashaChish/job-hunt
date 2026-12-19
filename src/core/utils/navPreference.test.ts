import { describe, expect, it } from 'vitest';
import { isNavPreferenceOpen, NAV_PREFERENCE_COOKIE, toNavPreferenceCookie } from './navPreference';

describe('navigation preference', () => {
  it('reads only the open value as open', () => {
    expect(isNavPreferenceOpen('open')).toBe(true);
    expect(isNavPreferenceOpen('closed')).toBe(false);
    expect(isNavPreferenceOpen('Open')).toBe(false);
    expect(isNavPreferenceOpen('')).toBe(false);
    expect(isNavPreferenceOpen(undefined)).toBe(false);
  });

  it('writes a cookie for the whole dashboard that lasts a year', () => {
    expect(toNavPreferenceCookie(true)).toBe(
      `${NAV_PREFERENCE_COOKIE}=open; path=/; max-age=31536000; SameSite=Lax`,
    );
    expect(toNavPreferenceCookie(false)).toBe(
      `${NAV_PREFERENCE_COOKIE}=closed; path=/; max-age=31536000; SameSite=Lax`,
    );
  });
});
