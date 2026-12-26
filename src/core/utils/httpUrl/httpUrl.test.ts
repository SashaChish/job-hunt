import { describe, expect, it } from 'vitest';
import { isHttpUrl } from './index';

describe('isHttpUrl', () => {
  it('accepts the address of a web page', () => {
    expect(isHttpUrl('https://nofluffjobs.com/pl/job/senior-frontend-1')).toBe(true);
    expect(isHttpUrl('http://example.com')).toBe(true);
  });

  it('refuses a script, data, a path and nothing', () => {
    expect(isHttpUrl("javascript:fetch('/api/settings')")).toBe(false);
    expect(isHttpUrl('JavaScript:alert(1)')).toBe(false);
    expect(isHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isHttpUrl('/api/run')).toBe(false);
    expect(isHttpUrl('')).toBe(false);
    expect(isHttpUrl(null)).toBe(false);
    expect(isHttpUrl(undefined)).toBe(false);
  });
});
