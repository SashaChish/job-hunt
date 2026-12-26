import { describe, expect, it } from 'vitest';
import { isLocalHost } from './http';

describe('isLocalHost', () => {
  it('accepts the names of this machine on any port', () => {
    expect(isLocalHost('localhost:4321')).toBe(true);
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('127.0.0.1:4322')).toBe(true);
    expect(isLocalHost('[::1]:4321')).toBe(true);
    expect(isLocalHost('LOCALHOST:4321')).toBe(true);
  });

  it('refuses another name, one that only starts like a local one, and no name', () => {
    expect(isLocalHost('rebind.example.com:4321')).toBe(false);
    expect(isLocalHost('localhost.example.com')).toBe(false);
    expect(isLocalHost('127.0.0.1.nip.io:4321')).toBe(false);
    expect(isLocalHost('0.0.0.0:4321')).toBe(false);
    expect(isLocalHost('')).toBe(false);
    expect(isLocalHost(null)).toBe(false);
  });
});
