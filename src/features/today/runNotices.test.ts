import { describe, expect, it } from 'vitest';
import { makeDay } from '@/core/schemas/dayFixture';
import { runNotices } from '@/features/today/runNotices';

const TODAY = '2026-12-15';
const inOrder = { latest: makeDay({ unread: [] }), unreadableDays: [], applicationsProblem: null, today: TODAY };

describe('runNotices', () => {
  it('is empty when everything is in order', () => {
    expect(runNotices(inOrder)).toEqual([]);
  });

  it('says when no run has been recorded', () => {
    expect(runNotices({ ...inOrder, latest: undefined })).toEqual([
      'No run has been recorded yet. The next run of find_jobs.py writes the first day file.',
    ]);
  });

  it('names the day of the last run when it was not today', () => {
    expect(runNotices({ ...inOrder, latest: makeDay({ date: '2026-12-14', unread: [] }) })).toEqual([
      'The last run was on Mon, 14 Dec 2026 at 13:56, not today.',
    ]);
  });

  it('lists the boards that could not be read', () => {
    expect(runNotices({ ...inOrder, latest: makeDay({ unread: ['theprotocol.it: 403', 'LinkedIn: login needed'] }) })).toEqual([
      'Could not read in the last run: theprotocol.it: 403; LinkedIn: login needed.',
    ]);
  });

  it('reports a damaged day file and a damaged status file', () => {
    const notices = runNotices({
      ...inOrder,
      unreadableDays: [{ date: '2026-12-14', problem: 'not in the expected shape' }],
      applicationsProblem: 'applications.json is not in the expected shape',
    });

    expect(notices).toEqual([
      'The day file of 2026-12-14 not in the expected shape.',
      'applications.json is not in the expected shape Statuses cannot be shown or saved until the file is fixed.',
    ]);
  });
});
