import { describe, expect, it } from 'vitest';
import { describeNextRun } from './index';

const WARSAW = { time: '09:00', timeZone: 'Europe/Warsaw' };

describe('describeNextRun', () => {
  it('names today while the time of the day is still ahead', () => {
    expect(describeNextRun(WARSAW, new Date('2026-12-16T07:59:00Z'))).toBe('today at 09:00');
  });

  it('names tomorrow once the time of the day has come', () => {
    expect(describeNextRun(WARSAW, new Date('2026-12-16T08:00:00Z'))).toBe('tomorrow at 09:00');
    expect(describeNextRun(WARSAW, new Date('2026-12-16T21:30:00Z'))).toBe('tomorrow at 09:00');
  });

  it('reads the time of the day in the time zone of the schedule', () => {
    const tokyo = { time: '09:00', timeZone: 'Asia/Tokyo' };

    expect(describeNextRun(tokyo, new Date('2026-12-15T23:59:00Z'))).toBe('today at 09:00');
    expect(describeNextRun(tokyo, new Date('2026-12-16T00:00:00Z'))).toBe('tomorrow at 09:00');
  });
});
