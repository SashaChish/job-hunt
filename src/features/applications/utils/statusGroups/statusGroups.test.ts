import { describe, expect, it } from 'vitest';
import { collectRoles } from '@/core/domain/roles';
import { makeApplication, makeDay, makeMatch } from '@/test/dayFixture';
import { toApplicationItems } from '@/features/applications/utils/applicationItems';
import { splitByState, statusGroupId } from './index';

const savedLongAgo = makeMatch({
  title: 'Saved long ago',
  identity: { company: 'longago', tokens: ['frontend'], levels: ['senior'] },
});
const savedYesterday = makeMatch({
  title: 'Saved yesterday',
  identity: { company: 'yesterday', tokens: ['frontend'], levels: ['senior'] },
});
const applied = makeMatch({
  title: 'Applied',
  identity: { company: 'applied', tokens: ['frontend'], levels: ['senior'] },
});
const rejected = makeMatch({
  title: 'Rejected',
  identity: { company: 'rejected', tokens: ['frontend'], levels: ['senior'] },
});
const unreviewed = makeMatch({
  title: 'Unreviewed',
  identity: { company: 'unreviewed', tokens: ['frontend'], levels: ['senior'] },
});
const roles = collectRoles([
  makeDay({ matches: [savedLongAgo, savedYesterday, applied, rejected, unreviewed] }),
]);
const items = toApplicationItems(roles);
const keyOf = (title: string): string =>
  roles.find((role) => role.match.title === title)?.key ?? '';
const applications = {
  [keyOf('Saved long ago')]: makeApplication({
    status: 'saved',
    since: '2026-11-01T10:00:00.000Z',
  }),
  [keyOf('Saved yesterday')]: makeApplication({
    status: 'saved',
    since: '2026-12-14T10:00:00.000Z',
  }),
  [keyOf('Applied')]: makeApplication({ status: 'applied' }),
  [keyOf('Rejected')]: makeApplication({ status: 'rejected' }),
};

describe('splitByState', () => {
  it('puts open statuses first and in pipeline order, closed ones after', () => {
    const { open, closed } = splitByState(items, applications);

    expect(open.map(({ status }) => status)).toEqual(['saved', 'applied']);
    expect(closed.map(({ status }) => status)).toEqual(['rejected']);
  });

  it('orders the roles of a group by how long they have waited, longest first', () => {
    const { open } = splitByState(items, applications);

    expect(open[0]?.items.map(({ title }) => title)).toEqual(['Saved long ago', 'Saved yesterday']);
  });

  it('leaves out statuses without roles and roles without a status', () => {
    const { open, closed } = splitByState(items, applications);
    const titles = [...open, ...closed].flatMap(({ items: groupItems }) =>
      groupItems.map(({ title }) => title),
    );

    expect(titles).not.toContain('Unreviewed');
    expect(titles).toHaveLength(4);
  });

  it('returns nothing before a status was set', () => {
    expect(splitByState(items, {})).toEqual({ open: [], closed: [] });
  });
});

describe('statusGroupId', () => {
  it('makes an id that works in a link', () => {
    expect(statusGroupId('not-interested')).toBe('status-not-interested');
  });
});
