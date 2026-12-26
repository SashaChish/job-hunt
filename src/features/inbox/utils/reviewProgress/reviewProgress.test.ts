import { describe, expect, it } from 'vitest';
import { makeApplication, makeMatch } from '@/test/dayFixture';
import { awaitingReview, reviewNote, type ReviewCard } from './index';

const card = (roleKey: string, isFromLatestRun: boolean): ReviewCard => ({
  roleKey,
  match: makeMatch(),
  isFromLatestRun,
});

describe('review progress', () => {
  const cards = [card('a', true), card('b', true), card('c', false)];

  it('counts the roles still without a status, a role with only a note among them', () => {
    const applications = {
      a: makeApplication({ status: 'applied' }),
      c: { status: null, note: 'ask Anna', updated: '2026-12-15T10:00:00.000Z' },
    };

    expect(awaitingReview(cards, applications).map(({ roleKey }) => roleKey)).toEqual(['b', 'c']);
  });

  it('says how many of the roles to review came from the latest run, as statuses change', () => {
    expect(reviewNote(cards, {})).toBe('2 from the latest run, 1 from earlier days.');
    expect(reviewNote(cards, { c: makeApplication({ status: 'saved' }) })).toBe(
      'New matches wait here until you set a status.',
    );
  });

  it('says when every role has a status, and when there is nothing to review', () => {
    const everyone = Object.fromEntries(
      ['a', 'b', 'c'].map((key) => [key, makeApplication({ status: 'saved' })]),
    );

    expect(reviewNote(cards, everyone)).toBe(
      'Every role here has a status now. They leave the Inbox when the page is opened again.',
    );
    expect(reviewNote([], {})).toBe(
      'Nothing to review. New matches of the next run will appear here.',
    );
  });
});
