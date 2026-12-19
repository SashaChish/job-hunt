const TICK_FACTORS = [1, 2, 2.5, 5, 10];

const tickStep = (value: number): number => {
  const roughStep = value / 3;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  return (
    TICK_FACTORS.map((factor) => factor * magnitude).find((step) => step >= roughStep) ?? value
  );
};

/** A round ceiling at or above the largest value, so the axis ends on a clean number. */
export const axisMax = (value: number): number => {
  if (value <= 4) return 4;
  return Math.ceil(value / tickStep(value)) * tickStep(value);
};

/** Tick values from 0 up to and including the axis maximum. */
export const axisTicks = (maximum: number): number[] => {
  if (maximum <= 4) return Array.from({ length: maximum + 1 }, (_unused, index) => index);
  const step = tickStep(maximum);
  const ticks: number[] = [];
  for (let tick = 0; tick <= maximum; tick += step) ticks.push(Math.round(tick * 100) / 100);
  return ticks;
};

export const formatTick = (value: number): string => {
  if (value >= 1_000_000) return `${value / 1_000_000}M`;
  if (value >= 10_000) return `${value / 1000}K`;
  return String(value);
};
