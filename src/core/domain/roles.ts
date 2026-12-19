import type { Applications } from '@/core/schemas/applicationSchema';
import type { Day, Match, Rejected } from '@/core/schemas/daySchema';
import { roleKey } from './roleKey';

export interface TrackedRole {
  key: string;
  match: Match;
  /** The earliest day the role was reported. */
  foundOn: string;
}

/** Every listed role once, newest first. */
export const collectRoles = (days: readonly Day[]): TrackedRole[] => {
  const roles = new Map<string, TrackedRole>();
  for (const day of days) {
    for (const match of day.matches) {
      const key = roleKey(match.identity);
      const earlier = roles.get(key);
      if (!earlier) {
        roles.set(key, { key, match, foundOn: day.date });
        continue;
      }
      const knownUrls = new Set(earlier.match.links.map(([, url]) => url));
      const newLinks = match.links.filter(([, url]) => !knownUrls.has(url));
      const foundOn = day.date < earlier.foundOn ? day.date : earlier.foundOn;
      earlier.match = { ...earlier.match, links: [...earlier.match.links, ...newLinks] };
      earlier.foundOn = foundOn;
    }
  }
  return [...roles.values()];
};

/** A filtered-out role with the day it was dropped and a key that is unique over every day. */
export interface DroppedRole {
  id: string;
  date: string;
  role: Rejected;
}

export const collectDroppedRoles = (days: readonly Day[]): DroppedRole[] =>
  days.flatMap((day) =>
    day.rejected.map((role, position): DroppedRole => ({
      id: `${day.date}#${position}`,
      date: day.date,
      role,
    })),
  );

/** The stored statuses of the listed roles; entries of roles that are no longer listed are left out. */
export const listedApplications = (
  roles: readonly TrackedRole[],
  applications: Applications,
): Applications =>
  Object.fromEntries(
    roles.flatMap(({ key }) => (applications[key] ? [[key, applications[key]]] : [])),
  );
