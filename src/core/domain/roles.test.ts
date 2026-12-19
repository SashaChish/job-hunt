import { describe, expect, it } from 'vitest';
import { makeApplication, makeDay, makeMatch } from '@/core/schemas/dayFixture';
import { collectDroppedRoles, collectRoles, listedApplications } from './roles';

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

describe('collectDroppedRoles', () => {
  it('pairs each filtered-out role with its day, newest day first', () => {
    const dropped = collectDroppedRoles([makeDay(), makeDay({ date: '2026-12-14' })]);

    expect(dropped.map(({ id, date, role }) => [id, date, role.title])).toEqual([
      ['2026-12-15#0', '2026-12-15', 'Mid Frontend Engineer'],
      ['2026-12-14#0', '2026-12-14', 'Mid Frontend Engineer'],
    ]);
  });
});

describe('listedApplications', () => {
  it('keeps only the statuses of roles that are still listed', () => {
    const roles = collectRoles([makeDay()]);
    const applications = {
      'netguru|frontend react|senior': makeApplication(),
      'gone|role|senior': makeApplication(),
    };

    expect(Object.keys(listedApplications(roles, applications))).toEqual([
      'netguru|frontend react|senior',
    ]);
  });
});
