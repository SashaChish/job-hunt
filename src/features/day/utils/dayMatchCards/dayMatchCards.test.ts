import { describe, expect, it } from 'vitest';
import { roleKey } from '@/core/domain/roleKey';
import { makeDay, makeMatch, makeRoleStatus } from '@/test/dayFixture';
import { dayMatchCards } from './index';

const unstatedMatch = makeMatch({
  title: 'Frontend Developer',
  company: 'Acme',
  salary_from: null,
  contracts: [],
  identity: { company: 'acme', tokens: ['frontend'], levels: [] },
});

describe('dayMatchCards', () => {
  it('puts the roles with a stated salary apart from the others', () => {
    const cards = dayMatchCards(makeDay({ matches: [unstatedMatch, makeMatch()] }), {});

    expect(cards.stated.map(({ match }) => match.company)).toEqual(['Netguru']);
    expect(cards.unstated.map(({ match }) => match.company)).toEqual(['Acme']);
  });

  it('keys each card by its role and keeps only the statuses of the roles of the day', () => {
    const key = roleKey(makeMatch().identity);
    const roleStatus = makeRoleStatus();

    const cards = dayMatchCards(makeDay(), { [key]: roleStatus, 'gone|role|senior': roleStatus });

    expect(cards.stated.map(({ roleKey: cardKey }) => cardKey)).toEqual([key]);
    expect(cards.roleStatuses).toEqual({ [key]: roleStatus });
  });
});
