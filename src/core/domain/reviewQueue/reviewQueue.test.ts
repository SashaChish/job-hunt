import { describe, expect, it } from 'vitest';
import { collectRoles } from '@/core/domain/roles';
import { makeDay, makeMatch, makeRoleStatus } from '@/test/dayFixture';
import { awaitingReview, reviewNote, toReviewQueue, type ReviewCard } from './index';

const card = (roleKey: string, isFromLatestRun: boolean): ReviewCard => ({
  roleKey,
  match: makeMatch(),
  isFromLatestRun,
});

describe('review queue', () => {
  const cards = [card('a', true), card('b', true), card('c', false)];

  it('makes a card of each role to review, with the statuses of those roles only', () => {
    const older = makeDay({
      date: '2026-12-14',
      matches: [
        makeMatch({
          title: 'Older',
          identity: { company: 'older', tokens: ['frontend'], levels: ['senior'] },
        }),
      ],
    });
    const toReview = collectRoles([makeDay(), older]);
    const [latestKey = '', olderKey = ''] = toReview.map(({ key }) => key);
    const noteOnly = { status: null, note: 'ask Anna', updated: '2026-12-15T10:00:00.000Z' };

    const queue = toReviewQueue({
      toReview,
      latestDate: '2026-12-15',
      roleStatuses: { [olderKey]: noteOnly, unrelated: makeRoleStatus() },
    });

    expect(queue.cards.map(({ roleKey, isFromLatestRun }) => [roleKey, isFromLatestRun])).toEqual([
      [latestKey, true],
      [olderKey, false],
    ]);
    expect(queue.roleStatuses).toEqual({ [olderKey]: noteOnly });
  });

  it('counts the roles still without a status, a role with only a note among them', () => {
    const roleStatuses = {
      a: makeRoleStatus({ status: 'applied' }),
      c: { status: null, note: 'ask Anna', updated: '2026-12-15T10:00:00.000Z' },
    };

    expect(awaitingReview(cards, roleStatuses).map(({ roleKey }) => roleKey)).toEqual(['b', 'c']);
  });

  it('says how many of the roles to review came from the latest run, as statuses change', () => {
    expect(reviewNote(cards, {})).toBe('2 from the latest run, 1 from earlier days.');
    expect(reviewNote(cards, { c: makeRoleStatus({ status: 'saved' }) })).toBe(
      'New matches wait here until you set a status.',
    );
  });

  it('says when every role has a status, and when there is nothing to review', () => {
    const everyone = Object.fromEntries(
      ['a', 'b', 'c'].map((key) => [key, makeRoleStatus({ status: 'saved' })]),
    );

    expect(reviewNote(cards, everyone)).toBe(
      'Every role here has a status now. They leave Review when the page is opened again.',
    );
    expect(reviewNote([], {})).toBe(
      'Nothing to review. New matches of the next run will appear here.',
    );
  });
});
