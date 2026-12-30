import { describe, expect, it } from 'vitest';
import { makeRoleStatus, makeDay, makeMatch } from '@/test/dayFixture';
import { collectRoles, pickRoleStatuses } from './index';

describe('collectRoles', () => {
  it('lists each role once, on the earliest day it was reported', () => {
    const first = makeDay({ date: '2026-12-14' });
    const second = makeDay({ date: '2026-12-15', matches: [makeMatch()] });

    const roles = collectRoles([second, first]);

    expect(roles).toHaveLength(1);
    expect(roles[0]?.foundOn).toBe('2026-12-14');
  });

  it('tells roles of the same company apart by title and level', () => {
    const day = makeDay({
      matches: [
        makeMatch(),
        makeMatch({
          title: 'Senior Backend Developer',
          identity: { company: 'netguru', tokens: ['backend'], levels: ['senior'] },
        }),
        makeMatch({
          title: 'Mid Frontend Developer',
          identity: { company: 'netguru', tokens: ['frontend', 'react'], levels: ['mid'] },
        }),
      ],
    });

    expect(collectRoles([day])).toHaveLength(3);
  });

  it('adds the links of a role reported again on another board', () => {
    const first = makeDay({ date: '2026-12-14' });
    const second = makeDay({
      date: '2026-12-15',
      matches: [
        makeMatch({
          links: [
            ['JustJoin.it', 'https://justjoin.it/job-offer/netguru'],
            ['No Fluff Jobs', 'https://nofluffjobs.com/job/netguru'],
          ],
        }),
      ],
    });

    const roles = collectRoles([second, first]);

    expect(roles[0]?.match.links).toEqual([
      ['JustJoin.it', 'https://justjoin.it/job-offer/netguru'],
      ['No Fluff Jobs', 'https://nofluffjobs.com/job/netguru'],
    ]);
    expect(first.matches[0]?.links).toHaveLength(1);
  });
});

describe('pickRoleStatuses', () => {
  it('keeps only the statuses of the roles asked for', () => {
    const roles = collectRoles([makeDay()]);
    const roleStatuses = {
      'netguru|frontend react|senior': makeRoleStatus(),
      'gone|role|senior': makeRoleStatus(),
    };

    expect(
      Object.keys(
        pickRoleStatuses(
          roleStatuses,
          roles.map(({ key }) => key),
        ),
      ),
    ).toEqual(['netguru|frontend react|senior']);
  });

  it('leaves out a role asked for that has no status', () => {
    expect(pickRoleStatuses({}, ['netguru|frontend react|senior'])).toEqual({});
  });
});
