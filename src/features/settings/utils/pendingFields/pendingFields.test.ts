import { describe, expect, it } from 'vitest';
import { pendingFieldsMessage, withPendingField } from './index';

describe('pending fields', () => {
  it('adds and removes a field, and returns the same set when nothing changes', () => {
    const empty: ReadonlySet<string> = new Set();
    const one = withPendingField(empty, 'a', true);
    expect([...one]).toEqual(['a']);
    expect(withPendingField(one, 'a', true)).toBe(one);
    expect(withPendingField(empty, 'a', false)).toBe(empty);
    expect([...withPendingField(one, 'a', false)]).toEqual([]);
  });

  it('names the fields that hold text', () => {
    expect(pendingFieldsMessage(['Search for', 'Companies'])).toBe(
      'Add or clear the text typed in Search for, Companies before saving.',
    );
  });
});
