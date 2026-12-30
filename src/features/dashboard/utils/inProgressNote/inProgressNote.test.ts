import { describe, expect, it } from 'vitest';
import { collectRoles } from '@/core/domain/roles';
import type { InProgressRole } from '@/core/domain/roleSummary';
import { makeDay, makeRoleStatus } from '@/test/dayFixture';
import { inProgressNote } from './index';

const [role] = collectRoles([makeDay()]);

const inProgress = (isOverdue: boolean): InProgressRole => {
  if (role === undefined) throw new Error('The fixture day has no role.');
  return { role, roleStatus: makeRoleStatus(), isOverdue };
};

describe('inProgressNote', () => {
  it('says how a role gets here when nothing is in progress', () => {
    expect(inProgressNote([])).toBe(
      'Nothing in progress yet. A role you save or apply to is followed here.',
    );
  });

  it('says that none waits too long', () => {
    expect(inProgressNote([inProgress(false)])).toBe(
      'None has waited 7 days or more in its status.',
    );
  });

  it('counts the roles that wait too long', () => {
    expect(inProgressNote([inProgress(true), inProgress(false)])).toBe(
      '1 has waited 7 days or more: time to follow up.',
    );
    expect(inProgressNote([inProgress(true), inProgress(true)])).toBe(
      '2 have waited 7 days or more: time to follow up.',
    );
  });
});
