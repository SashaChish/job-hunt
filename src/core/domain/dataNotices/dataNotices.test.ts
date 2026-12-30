import { describe, expect, it } from 'vitest';
import { dataNotices } from './index';

describe('dataNotices', () => {
  it('is empty when everything is in order', () => {
    expect(dataNotices({ dayProblems: [], roleStatusesProblem: null })).toEqual([]);
  });

  it('reports a day whose report is damaged and statuses that are damaged', () => {
    const notices = dataNotices({
      dayProblems: [{ date: '2026-12-14', problem: 'not in the expected shape' }],
      roleStatusesProblem: 'The statuses are not in the expected shape (status: Invalid input).',
    });

    expect(notices).toEqual([
      'The report of 2026-12-14 is not in the expected shape.',
      'The statuses are not in the expected shape (status: Invalid input). Those roles are left out of every list until their statuses are in order again.',
    ]);
  });
});
