import type { RoleStatuses } from '@/core/schemas/roleStatus';
import type { DayHead, Match } from '@/core/schemas/daySchema';
import { roleKey } from '@/core/domain/roleKey';

export interface TrackedRole {
  key: string;
  match: Match;
  foundOn: string;
}

export interface RoleCard {
  readonly roleKey: string;
  readonly match: Match;
}

export const collectRoles = (days: readonly DayHead[]): TrackedRole[] => {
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

export const pickRoleStatuses = (
  roleStatuses: RoleStatuses,
  keys: readonly string[],
): RoleStatuses =>
  Object.fromEntries(
    keys.flatMap((key) => {
      const roleStatus = roleStatuses[key];
      return roleStatus === undefined ? [] : [[key, roleStatus]];
    }),
  );
