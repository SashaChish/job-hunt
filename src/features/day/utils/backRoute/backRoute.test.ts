import { describe, expect, it } from 'vitest';
import { backRouteOf } from './index';

const HOST = 'localhost:4321';
const AT = (path: string): string => `http://${HOST}${path}`;

describe('backRouteOf', () => {
  it('leads back to the page of the dashboard the day was opened from, with what its address holds', () => {
    expect(backRouteOf(AT('/'), HOST)).toBe('/');
    expect(backRouteOf(AT('/search?q=react&status=in+progress'), HOST)).toBe(
      '/search?q=react&status=in+progress',
    );
    expect(backRouteOf(AT('/history?month=2026-12'), HOST)).toBe('/history?month=2026-12');
  });

  it('leads to History when the browser names no page, as for a day opened by its address', () => {
    expect(backRouteOf(null, HOST)).toBe('/history');
    expect(backRouteOf('', HOST)).toBe('/history');
    expect(backRouteOf('not an address', HOST)).toBe('/history');
    expect(backRouteOf(AT('/'), null)).toBe('/history');
  });

  it('leads to History when the page named is a day, as after a reload, so Back never leads to the day itself', () => {
    expect(backRouteOf(AT('/day/2026-12-30'), HOST)).toBe('/history');
    expect(backRouteOf(AT('/day/2026-12-29'), HOST)).toBe('/history');
  });

  it('leads to History when the page is on another host, even one that spells this host in its address', () => {
    expect(backRouteOf('https://example.com/', HOST)).toBe('/history');
    expect(backRouteOf(`https://example.com/?next=${HOST}`, HOST)).toBe('/history');
    expect(backRouteOf(`http://${HOST}@example.com/`, HOST)).toBe('/history');
    expect(backRouteOf('http://localhost:4322/', HOST)).toBe('/history');
  });
});
