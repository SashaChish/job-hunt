import type { TrackedRole } from '@/core/domain/roles';
import type { ApplicationItem } from '@/features/applications/types';

export const toApplicationItems = (roles: readonly TrackedRole[]): ApplicationItem[] =>
  roles.map(({ key, match, foundOn }) => ({
    key,
    title: match.title,
    company: match.company,
    links: match.links,
    foundOn,
  }));
