/** Where the highest value of a chart is: the first date that holds it, in the first series that holds it there. */
export interface ChartPeak {
  readonly dateIndex: number;
  readonly seriesIndex: number;
  readonly value: number;
}

/** The peak of a chart's series, whichever series it is in; null when no value is above zero. */
export const chartPeak = (
  series: readonly { values: readonly (number | null)[] }[],
): ChartPeak | null => {
  let peak: ChartPeak | null = null;
  series.forEach(({ values }, seriesIndex) => {
    values.forEach((value, dateIndex) => {
      if (value === null || value <= 0) return;
      const isHigher = peak === null || value > peak.value;
      const isEarlierTie = peak !== null && value === peak.value && dateIndex < peak.dateIndex;
      if (isHigher || isEarlierTie) peak = { dateIndex, seriesIndex, value };
    });
  });
  return peak;
};

/** Whether a date has a run: a day without one has no value in any series, and no page. */
export const hasRunOn = (
  series: readonly { values: readonly (number | null)[] }[],
  dateIndex: number,
): boolean =>
  series.some(({ values }) => values[dateIndex] !== null && values[dateIndex] !== undefined);
