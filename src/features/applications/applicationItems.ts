import type { TrackedRole } from '@/core/domain/roles';

/** What the applications table shows about one listed role. */
export interface ApplicationItem {
  key: string;
  title: string;
  company: string;
  links: readonly (readonly [string, string])[];
  foundOn: string;
}

export const toApplicationItems = (roles: readonly TrackedRole[]): ApplicationItem[] =>
  roles.map(({ key, match, foundOn }) => ({
    key,
    title: match.title,
    company: match.company,
    links: match.links,
    foundOn,
  }));
