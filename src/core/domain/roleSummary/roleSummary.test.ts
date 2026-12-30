import { describe, expect, it } from 'vitest';
import { collectRoles } from '@/core/domain/roles';
import { makeRoleStatus, makeDay, makeMatch } from '@/test/dayFixture';
import { summarizeRoles } from './index';

const NOW = new Date('2026-12-15T12:00:00');
const daysAgo = (days: number): string => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const older = makeDay({
  date: '2026-12-14',
  matches: [
    makeMatch({
      title: 'Older unreviewed',
      identity: { company: 'older', tokens: ['frontend'], levels: ['senior'] },
    }),
  ],
});
const latest = makeDay({ matches: [makeMatch({ title: 'Latest unreviewed' })] });
const third = makeDay({
  date: '2026-12-13',
  matches: [
    makeMatch({
      title: 'Third',
      identity: { company: 'third', tokens: ['frontend'], levels: ['senior'] },
    }),
  ],
});

describe('summarizeRoles', () => {
  it('lists the roles without a status, newest first', () => {
    const roles = collectRoles([latest, older]);

    const summary = summarizeRoles({ roles, roleStatuses: {}, now: NOW });

    expect(summary.toReview.map(({ match }) => match.title)).toEqual([
      'Latest unreviewed',
      'Older unreviewed',
    ]);
    expect(summary.inProgress).toEqual([]);
  });

  it('keeps roles of earlier days to review until they get a status', () => {
    const roles = collectRoles([latest, older]);
    const roleStatuses = { [roles[0]?.key ?? '']: makeRoleStatus({ status: 'saved' }) };

    const summary = summarizeRoles({ roles, roleStatuses, now: NOW });

    expect(summary.toReview.map(({ match }) => match.title)).toEqual(['Older unreviewed']);
    expect(summary.inProgress.map(({ role }) => role.match.title)).toEqual(['Latest unreviewed']);
  });

  it('lists the open roles longest in their status first, and not the closed ones', () => {
    const roles = collectRoles([latest, older, third]);
    const roleStatuses = {
      [roles[0]?.key ?? '']: makeRoleStatus({ status: 'applied', since: daysAgo(3) }),
      [roles[1]?.key ?? '']: makeRoleStatus({ status: 'rejected', since: daysAgo(20) }),
      [roles[2]?.key ?? '']: makeRoleStatus({ status: 'interview', since: daysAgo(14) }),
    };

    const { inProgress } = summarizeRoles({ roles, roleStatuses, now: NOW });

    expect(inProgress.map(({ role, isOverdue }) => [role.match.title, isOverdue])).toEqual([
      ['Third', true],
      ['Latest unreviewed', false],
    ]);
  });

  it('never marks an offer for a follow-up, however long it has waited', () => {
    const roles = collectRoles([latest]);
    const roleStatuses = {
      [roles[0]?.key ?? '']: makeRoleStatus({ status: 'offer', since: daysAgo(30) }),
    };

    expect(summarizeRoles({ roles, roleStatuses, now: NOW }).inProgress[0]?.isOverdue).toBe(false);
  });

  it('is empty before anything was listed', () => {
    expect(summarizeRoles({ roles: [], roleStatuses: {}, now: NOW })).toEqual({
      toReview: [],
      inProgress: [],
    });
  });
});
