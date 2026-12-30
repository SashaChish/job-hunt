import { describe, expect, it } from 'vitest';
import { historyHeadline } from './index';

describe('historyHeadline', () => {
  it('counts the days and roles since the first report', () => {
    expect(historyHeadline({ dayCount: 12, roleCount: 1, firstDate: '2026-12-01' })).toBe(
      '12 days tracked, 1 role found, since Tue, 1 Dec 2026.',
    );
  });

  it('says nothing of a first day before any report', () => {
    expect(historyHeadline({ dayCount: 0, roleCount: 0, firstDate: undefined })).toBe(
      '0 days tracked, 0 roles found.',
    );
  });
});
