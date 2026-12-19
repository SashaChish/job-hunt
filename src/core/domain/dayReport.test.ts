import { describe, expect, it } from 'vitest';
import { makeDay, makeMatch } from '@/core/schemas/dayFixture';
import type { RunOfADay } from './dayReport';
import { foldDay } from './dayReport';

const at = (hour: number, minute = 0): Date => new Date(2026, 11, 15, hour, minute);

const run = (overrides: Partial<RunOfADay> = {}): RunOfADay => ({
  id: 1,
  startedAt: at(9),
  endedAt: at(9, 2),
  isFirstRun: false,
  checked: 10,
  otherTitles: 1,
  boards: [],
  unread: [],
  matches: [],
  rejected: [],
  ...overrides,
});

const netguru = (tokens = ['frontend', 'react']): ReturnType<typeof makeMatch> =>
  makeMatch({ identity: { company: 'netguru', tokens, levels: ['senior'] } });

describe('foldDay', () => {
  it('adds the matches and the filtered-out roles of every run, in the order they ran', () => {
    const other = makeMatch({
      company: 'STX Next',
      identity: { company: 'stx next', tokens: ['frontend'], levels: ['senior'] },
    });
    const drop = {
      source: 'Ashby',
      title: 'Mid Frontend Engineer',
      company: 'Trading212',
      contracts: [],
      reason: 'level is Mid',
      url: null,
    };

    const day = foldDay('2026-12-15', [
      run({ id: 1, matches: [netguru()], rejected: [drop] }),
      run({
        id: 2,
        startedAt: at(14),
        endedAt: at(14, 3),
        matches: [other],
        rejected: [{ ...drop, reason: 'onsite' }],
      }),
    ]);

    expect(day.date).toBe('2026-12-15');
    expect(day.matches.map(({ company }) => company)).toEqual(['Netguru', 'STX Next']);
    expect(day.rejected.map(({ reason }) => reason)).toEqual(['level is Mid', 'onsite']);
  });

  it('adds a role found again only once', () => {
    const again = netguru();
    const sameRoleInOtherWords = netguru(['frontend', 'react', 'developer']);
    const otherLevel = makeMatch({
      identity: { company: 'netguru', tokens: ['frontend', 'react'], levels: ['mid'] },
    });

    const day = foldDay('2026-12-15', [
      run({ id: 1, matches: [again] }),
      run({
        id: 2,
        startedAt: at(14),
        endedAt: at(14, 3),
        matches: [again, sameRoleInOtherWords, otherLevel],
      }),
    ]);

    expect(day.matches).toHaveLength(2);
    expect(day.matches[1]?.identity.levels).toEqual(['mid']);
  });

  it('keeps two roles of different companies with the same title words', () => {
    const second = makeMatch({
      company: 'Other',
      identity: { company: 'other', tokens: ['frontend', 'react'], levels: ['senior'] },
    });

    const day = foldDay('2026-12-15', [
      run({ matches: [netguru()] }),
      run({ id: 2, startedAt: at(14), endedAt: at(14, 3), matches: [second] }),
    ]);

    expect(day.matches).toHaveLength(2);
  });

  it('adds a filtered-out role only once for the same board, title, company and reason', () => {
    const drop = makeDay().rejected[0];
    if (drop === undefined) throw new Error('The fixture holds a filtered-out role.');

    const day = foldDay('2026-12-15', [
      run({ rejected: [drop] }),
      run({
        id: 2,
        startedAt: at(14),
        endedAt: at(14, 3),
        rejected: [drop, { ...drop, reason: 'another location' }],
      }),
    ]);

    expect(day.rejected.map(({ reason }) => reason)).toEqual([drop.reason, 'another location']);
  });

  it('takes each board from the latest run that read it, and lets its new postings add up over the day', () => {
    const justjoin = { name: 'JustJoin.it', listings: 50, fresh: 9, notes: [] };
    const nfj = {
      name: 'No Fluff Jobs',
      listings: 19,
      fresh: 1,
      notes: ['search has 3 pages and only 2 are readable'],
    };

    const day = foldDay('2026-12-15', [
      run({ boards: [nfj, justjoin] }),
      run({
        id: 2,
        startedAt: at(14),
        endedAt: at(14, 3),
        boards: [{ ...justjoin, listings: 63, fresh: 4, notes: [] }],
      }),
    ]);

    expect(day.boards).toEqual([
      { ...nfj, fresh: 1 },
      { ...justjoin, listings: 63, fresh: 13 },
    ]);
  });

  it('takes the warnings and the boards that could not be read from the latest run that read any board', () => {
    const nfj = { name: 'No Fluff Jobs', listings: 19, fresh: 1, notes: ['a page was unreadable'] };
    const unread = [{ board: 'theprotocol.it', reason: '403' }];

    const withLaterBareRun = foldDay('2026-12-15', [
      run({ boards: [nfj], unread }),
      run({ id: 2, startedAt: at(14), endedAt: at(14, 3) }),
    ]);
    expect(withLaterBareRun.warnings).toEqual(['No Fluff Jobs: a page was unreadable']);
    expect(withLaterBareRun.unread).toEqual(['theprotocol.it: 403']);

    const withLaterRead = foldDay('2026-12-15', [
      run({ boards: [nfj], unread }),
      run({ id: 2, startedAt: at(14), endedAt: at(14, 3), boards: [nfj] }),
    ]);
    expect(withLaterRead.warnings).toEqual(['No Fluff Jobs: a page was unreadable']);
    expect(withLaterRead.unread).toEqual([]);
  });

  it('lists the boards in the order of the boards, and one that is not listed last', () => {
    const day = foldDay('2026-12-15', [
      run({
        boards: [
          { name: 'Ashby', listings: 1, fresh: 0, notes: [] },
          { name: 'New Board', listings: 1, fresh: 0, notes: [] },
          { name: 'No Fluff Jobs', listings: 1, fresh: 0, notes: [] },
        ],
      }),
    ]);

    expect(day.boards.map(({ name }) => name)).toEqual(['No Fluff Jobs', 'Ashby', 'New Board']);
  });

  it('adds up the postings checked and the other titles, and keeps that one run was a first run', () => {
    const day = foldDay('2026-12-15', [
      run({ checked: 40, otherTitles: 3 }),
      run({
        id: 2,
        startedAt: at(14),
        endedAt: at(14, 3),
        checked: 12,
        otherTitles: 0,
        isFirstRun: true,
      }),
    ]);

    expect(day).toMatchObject({ checked: 52, other_titles: 3, first_run: true });
  });

  it('dates the report from its latest run, in the local time of the day', () => {
    const morning = run({ startedAt: at(9), endedAt: at(9, 5) });
    const evening = run({ id: 2, startedAt: at(21, 51), endedAt: at(21, 53) });
    const stillOpen = run({ id: 3, startedAt: at(23, 30), endedAt: null });

    expect(foldDay('2026-12-15', [morning, evening]).updated).toBe('21:53');
    expect(foldDay('2026-12-15', [morning, evening, stillOpen]).updated).toBe('23:30');
  });
});
