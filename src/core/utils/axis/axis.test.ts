import { describe, expect, it } from 'vitest';
import { axisMax, axisTicks, formatTick } from './index';

describe('axisMax', () => {
  it('gives small values room for labels', () => {
    expect(axisMax(0)).toBe(4);
    expect(axisMax(3)).toBe(4);
  });

  it('ends on a round number above the largest value', () => {
    expect(axisMax(5)).toBe(6);
    expect(axisMax(66)).toBe(75);
    expect(axisMax(668)).toBe(750);
    expect(axisMax(75)).toBe(75);
  });
});

describe('axisTicks', () => {
  it('counts by one on a small axis', () => {
    expect(axisTicks(4)).toEqual([0, 1, 2, 3, 4]);
  });

  it('steps by a round number on a large axis', () => {
    expect(axisTicks(75)).toEqual([0, 25, 50, 75]);
    expect(axisTicks(750)).toEqual([0, 250, 500, 750]);
    expect(axisTicks(2000)).toEqual([0, 1000, 2000]);
  });
});

describe('formatTick', () => {
  it('shortens large numbers', () => {
    expect(formatTick(668)).toBe('668');
    expect(formatTick(25000)).toBe('25K');
    expect(formatTick(2_000_000)).toBe('2M');
  });
});
