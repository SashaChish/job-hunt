import { describe, expect, it } from 'vitest';
import { scheduleChangeSchema } from './runSchema';

describe('scheduleChangeSchema', () => {
  it('accepts a time as HH:MM', () => {
    expect(scheduleChangeSchema.safeParse({ isEnabled: true, time: '09:30' }).success).toBe(true);
  });

  it.each(['24:00', '09:60', '9:30', '09:30:00', ''])(
    'refuses %s with the page message',
    (time) => {
      const result = scheduleChangeSchema.safeParse({ isEnabled: true, time });

      expect(result.error?.issues.map(({ message }) => message)).toEqual([
        'Enter the time as HH:MM.',
      ]);
    },
  );
});
