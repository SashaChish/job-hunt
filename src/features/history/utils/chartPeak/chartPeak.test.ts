import { describe, expect, it } from 'vitest';
import { chartPeak, hasRunOn } from './index';

describe('chartPeak', () => {
  it('finds the peak in whichever series holds it', () => {
    expect(chartPeak([{ values: [3, 5, null] }, { values: [8, 2, null] }])).toEqual({
      dateIndex: 0,
      seriesIndex: 1,
      value: 8,
    });
  });

  it('takes the first date of a tie, and the first series on that date', () => {
    expect(chartPeak([{ values: [1, 6, 6] }, { values: [6, 6, 1] }])).toEqual({
      dateIndex: 0,
      seriesIndex: 1,
      value: 6,
    });
  });

  it('is null for a chart with no value above zero', () => {
    expect(chartPeak([{ values: [0, null] }])).toBeNull();
    expect(chartPeak([])).toBeNull();
  });
});

describe('hasRunOn', () => {
  it('is true for a date with a value in any series, zero included', () => {
    const series = [{ values: [null, 0, null] }, { values: [null, null, 4] }];

    expect(hasRunOn(series, 0)).toBe(false);
    expect(hasRunOn(series, 1)).toBe(true);
    expect(hasRunOn(series, 2)).toBe(true);
  });
});
