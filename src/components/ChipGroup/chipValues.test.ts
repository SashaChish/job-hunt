import { describe, expect, it } from 'vitest';
import { toggleChoice, withheldChoices } from './chipValues';

const options = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
  { value: 'c', label: 'C' },
];

describe('chip values', () => {
  it('lists the stored values that are not offered, labelled as stored', () => {
    expect(withheldChoices(options, ['b', 'old', 'old'])).toEqual([{ value: 'old', label: 'old' }]);
  });

  it('keeps a value that is no longer offered when another is toggled', () => {
    expect(toggleChoice(options, ['c', 'old'], 'a')).toEqual(['a', 'c', 'old']);
    expect(toggleChoice(options, ['a', 'old'], 'a')).toEqual(['old']);
  });

  it('drops a value that is no longer offered only when it is toggled itself', () => {
    expect(toggleChoice(options, ['a', 'old'], 'old')).toEqual(['a']);
  });
});
