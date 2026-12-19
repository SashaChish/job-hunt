import { describe, expect, it } from 'vitest';
import { collectRoles } from '@/core/domain/roles';
import { makeApplication, makeDay, makeMatch } from '@/core/schemas/dayFixture';
import { summarizeToday } from './todaySummary';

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

describe('summarizeToday', () => {
  it('lists the roles without a status, newest first', () => {
    const roles = collectRoles([latest, older]);

    const summary = summarizeToday({ roles, applications: {}, latestDate: latest.date, now: NOW });

    expect(summary.toReview.map(({ match }) => match.title)).toEqual([
      'Latest unreviewed',
      'Older unreviewed',
    ]);
    expect(summary.fromLatestRun).toBe(1);
    expect(summary.inProgress).toBe(0);
    expect(summary.waiting).toBe(0);
  });

  it('keeps roles of earlier days in the inbox until they get a status', () => {
    const roles = collectRoles([latest, older]);
    const applications = { [roles[0]?.key ?? '']: makeApplication({ status: 'saved' }) };

    const summary = summarizeToday({ roles, applications, latestDate: latest.date, now: NOW });

    expect(summary.toReview.map(({ match }) => match.title)).toEqual(['Older unreviewed']);
    expect(summary.fromLatestRun).toBe(0);
    expect(summary.inProgress).toBe(1);
  });

  it('counts the open roles that have waited too long, and not the closed ones', () => {
    const roles = collectRoles([latest, older]);
    const applications = {
      [roles[0]?.key ?? '']: makeApplication({ status: 'applied', since: daysAgo(10) }),
      [roles[1]?.key ?? '']: makeApplication({ status: 'rejected', since: daysAgo(20) }),
    };

    const summary = summarizeToday({ roles, applications, latestDate: latest.date, now: NOW });

    expect(summary.inProgress).toBe(1);
    expect(summary.waiting).toBe(1);
  });

  it('is empty before anything was listed', () => {
    expect(
      summarizeToday({ roles: [], applications: {}, latestDate: undefined, now: NOW }),
    ).toEqual({ toReview: [], fromLatestRun: 0, inProgress: 0, waiting: 0 });
  });
});
