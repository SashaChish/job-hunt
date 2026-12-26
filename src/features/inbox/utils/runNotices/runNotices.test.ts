import { describe, expect, it } from 'vitest';
import { makeDay } from '@/test/dayFixture';
import { runNotices } from './index';

const TODAY = '2026-12-15';
const inOrder = {
  latest: makeDay({ unread: [] }),
  dayProblems: [],
  applicationsProblem: null,
  today: TODAY,
};

describe('runNotices', () => {
  it('is empty when everything is in order', () => {
    expect(runNotices(inOrder)).toEqual([]);
  });

  it('says when no run has been recorded', () => {
    expect(runNotices({ ...inOrder, latest: undefined })).toEqual([
      'No run has been recorded yet. The first run of the shortlist records the first day.',
    ]);
  });

  it('names the day of the last run when it was not today', () => {
    expect(runNotices({ ...inOrder, latest: makeDay({ date: '2026-12-14', unread: [] }) })).toEqual(
      ['The last run was on Mon, 14 Dec 2026 at 13:56, not today.'],
    );
  });

  it('lists the boards that could not be read', () => {
    expect(
      runNotices({
        ...inOrder,
        latest: makeDay({
          unread: [
            { board: 'theprotocol.it', reason: '403' },
            { board: 'LinkedIn', reason: 'login needed' },
          ],
        }),
      }),
    ).toEqual(['Could not read in the last run: theprotocol.it: 403; LinkedIn: login needed.']);
  });

  it('reports a day whose report is damaged and statuses that are damaged', () => {
    const notices = runNotices({
      ...inOrder,
      dayProblems: [{ date: '2026-12-14', problem: 'not in the expected shape' }],
      applicationsProblem: 'The statuses are not in the expected shape (status: Invalid input).',
    });

    expect(notices).toEqual([
      'The report of 2026-12-14 is not in the expected shape.',
      'The statuses are not in the expected shape (status: Invalid input). Those roles are left out of every list until their statuses are in order again.',
    ]);
  });
});
