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

/** The calendar day and the clock time a moment has in a time zone, as "YYYY-MM-DD" and "HH:MM". */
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

/** The moment at which a calendar day reaches a clock time in a time zone. */
export const momentOf = (date: string, time: string, timeZone: string): Date => {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  let guess = wallTime;
  // The offset of the zone is read off a first guess and corrected once more, so that it also holds around the hour in which it changes.
  for (let round = 0; round < 2; round += 1) {
    const { date: localDate, time: localTime } = localParts(new Date(guess), timeZone);
    const [localYear, localMonth, localDay] = localDate.split('-').map(Number);
    const [localHour, localMinute] = localTime.split(':').map(Number);
    const offset = Date.UTC(localYear, localMonth - 1, localDay, localHour, localMinute) - guess;
    guess = wallTime - offset;
  }
  return new Date(guess);
};

/** When the crawl of the day is due: the moment the clock of the schedule reaches its time. */
export const dueMoment = (now: Date, time: string, timeZone: string): Date =>
  momentOf(localParts(now, timeZone).date, time, timeZone);

export interface DueCheck {
  readonly isEnabled: boolean;
  /** "HH:MM" in the time zone of the schedule. */
  readonly time: string;
  /** When a scheduled crawl last started; null before the first one. */
  readonly lastStartedAt: Date | null;
  /** When the schedule was last switched on or moved; null before. */
  readonly changedAt: Date | null;
  readonly timeZone: string;
}

/**
 * A crawl is due when the schedule is on, the time has come since the schedule was last changed, and no crawl has
 * started since then today. So a dashboard that was not running at the time starts the crawl when it is back, and a
 * schedule switched on or moved to a time already past today waits for the next day.
 */
export const isCrawlDue = (
  { isEnabled, time, lastStartedAt, changedAt, timeZone }: DueCheck,
  now: Date,
): boolean => {
  const due = dueMoment(now, time, timeZone);
  if (!isEnabled || now < due) return false;
  if (changedAt !== null && changedAt >= due) return false;
  return lastStartedAt === null || lastStartedAt < due;
};
