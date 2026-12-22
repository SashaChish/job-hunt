import { describe, expect, it } from 'vitest';
import { makeDay } from '@/test/dayFixture';
import type { Rejected } from '@/core/schemas/daySchema';
import { groupRejections, rejectionGroupName } from './index';

const dropped = (reason: string): Rejected => ({
  source: 'Ashby',
  title: 'Frontend Engineer',
  company: 'X',
  contracts: [],
  reason,
});

describe('rejectionGroupName', () => {
  it('replaces the date so that the same rule gives one group', () => {
    expect(rejectionGroupName('posted 8 Dec 2026 (more than 10 days ago)')).toBe(
      'posted … (more than 10 days ago)',
    );
    expect(rejectionGroupName('onsite')).toBe('onsite');
  });
});

describe('groupRejections', () => {
  it('groups by reason, the largest group first, then by name', () => {
    const groups = groupRejections([
      dropped('onsite'),
      dropped('posted 8 Dec 2026 (more than 10 days ago)'),
      dropped('level is Mid'),
      dropped('posted 13 May 2026 (more than 10 days ago)'),
      dropped('onsite'),
    ]);

    expect(groups.map(({ name, roles }) => [name, roles.length])).toEqual([
      ['onsite', 2],
      ['posted … (more than 10 days ago)', 2],
      ['level is Mid', 1],
    ]);
  });

  it('puts the roles dropped by the title rule last, however many they are', () => {
    const byTitle: Rejected = { ...dropped('no looked-for word in the title'), stage: 'title' };
    const groups = groupRejections([
      byTitle,
      byTitle,
      byTitle,
      dropped('level is mid'),
      dropped('onsite'),
    ]);

    expect(groups.map(({ name, roles }) => [name, roles.length])).toEqual([
      ['level is mid', 1],
      ['onsite', 1],
      ['no looked-for word in the title', 3],
    ]);
  });

  it('keeps the order of the roles inside a group', () => {
    const roles = makeDay().rejected;

    expect(groupRejections(roles)[0]?.roles).toEqual(roles);
  });
});
