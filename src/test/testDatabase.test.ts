import { describe, expect, it } from 'vitest';
import { ownerPidOf } from './testDatabase';

describe('ownerPidOf', () => {
  it('reads the process that made a test database', () => {
    expect(ownerPidOf('jobhunt_test_4242_a1b2c3')).toBe(4242);
  });

  it('knows no process for a name of another shape, so that database is never dropped', () => {
    expect(ownerPidOf('jobhunt_test_a1b2c3')).toBeUndefined();
    expect(ownerPidOf('jobhunt')).toBeUndefined();
    expect(ownerPidOf('jobhunt_copy_check')).toBeUndefined();
    expect(ownerPidOf('jobhunt_test_4242_a1b2c3_extra')).toBeUndefined();
  });
});
