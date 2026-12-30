import { describe, expect, it } from 'vitest';
import { statusSavedNotice } from './index';

describe('statusSavedNotice', () => {
  it('names the role and its new status, and offers to undo', () => {
    const undo = (): void => undefined;

    expect(statusSavedNotice('Senior Frontend Developer', 'not-interested', undo)).toEqual({
      kind: 'success',
      title: 'Status saved',
      text: 'Senior Frontend Developer: Not interested.',
      action: { label: 'Undo', onSelect: undo },
    });
  });
});
