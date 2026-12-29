import { MIN_AWAKE_BEFORE_CRAWL_MS, SLEEP_GAP_MS } from '@/core/constants/limits';

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatterIn = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = formatters.get(timeZone);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
};

export const localParts = (moment: Date, timeZone: string): { date: string; time: string } => {
  const parts = Object.fromEntries(
    formatterIn(timeZone)
      .formatToParts(moment)
      .map(({ type, value }): [string, string] => [type, value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
};

export const momentOf = (date: string, time: string, timeZone: string): Date => {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  let guess = wallTime;
  // A second round, so the offset also holds around the hour in which the zone changes it.
  for (let round = 0; round < 2; round += 1) {
    const { date: localDate, time: localTime } = localParts(new Date(guess), timeZone);
    const [localYear, localMonth, localDay] = localDate.split('-').map(Number);
    const [localHour, localMinute] = localTime.split(':').map(Number);
    const offset = Date.UTC(localYear, localMonth - 1, localDay, localHour, localMinute) - guess;
    guess = wallTime - offset;
  }
  return new Date(guess);
};

export const dueMoment = (now: Date, time: string, timeZone: string): Date =>
  momentOf(localParts(now, timeZone).date, time, timeZone);

export interface DueCheck {
  readonly isEnabled: boolean;
  readonly time: string;
  readonly lastStartedAt: Date | null;
  readonly changedAt: Date | null;
  readonly timeZone: string;
  readonly sleepCutAt: Date | null;
}

export const isCrawlDue = (
  { isEnabled, time, lastStartedAt, changedAt, timeZone, sleepCutAt }: DueCheck,
  now: Date,
): boolean => {
  const due = dueMoment(now, time, timeZone);
  if (!isEnabled || now < due) return false;
  if (changedAt !== null && changedAt >= due) return false;
  if (lastStartedAt === null || lastStartedAt < due) return true;
  return sleepCutAt !== null && sleepCutAt > lastStartedAt;
};

export interface AwakeWindow {
  readonly lastTickAt: Date;
  readonly wokeAt: Date;
}

export const awakeWindowAt = (previous: AwakeWindow | null, now: Date): AwakeWindow => {
  if (previous === null || now.getTime() - previous.lastTickAt.getTime() > SLEEP_GAP_MS)
    return { lastTickAt: now, wokeAt: now };
  return { lastTickAt: now, wokeAt: previous.wokeAt };
};

export const isAwakeLongEnough = (wokeAt: Date, now: Date): boolean =>
  now.getTime() - wokeAt.getTime() >= MIN_AWAKE_BEFORE_CRAWL_MS;
