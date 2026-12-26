export interface ChartPeak {
  readonly dateIndex: number;
  readonly seriesIndex: number;
  readonly value: number;
}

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

export const hasRunOn = (
  series: readonly { values: readonly (number | null)[] }[],
  dateIndex: number,
): boolean =>
  series.some(({ values }) => values[dateIndex] !== null && values[dateIndex] !== undefined);
