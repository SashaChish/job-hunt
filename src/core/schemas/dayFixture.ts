import type { Application } from './applicationSchema';
import type { Day, Match } from './daySchema';

export const makeMatch = (overrides: Partial<Match> = {}): Match => ({
  source: 'JustJoin.it',
  title: 'Senior Frontend Developer',
  company: 'Netguru',
  work_mode: 'remote',
  cities: [],
  contracts: ['B2B 20 000–25 000 PLN/mo'],
  matched: ['React', 'TypeScript'],
  missing: ['Playwright'],
  notes: [],
  salary_from: 20000,
  is_polish: false,
  seniorities: ['senior'],
  posted_on: '2026-12-15',
  links: [['JustJoin.it', 'https://justjoin.it/job-offer/netguru']],
  identity: { company: 'netguru', tokens: ['frontend', 'react'], levels: ['senior'] },
  ...overrides,
});

export const makeDay = (overrides: Partial<Day> = {}): Day => ({
  date: '2026-12-15',
  first_run: false,
  matches: [makeMatch()],
  rejected: [{ source: 'Ashby', title: 'Mid Frontend Engineer', company: 'Trading212', contracts: [], reason: 'level is Mid', url: 'https://example.com/mid' }],
  other_titles: 10,
  checked: 100,
  boards: [{ name: 'JustJoin.it', listings: 50, fresh: 9, notes: [] }],
  warnings: [],
  unread: ['theprotocol.it: 403'],
  updated: '13:56',
  ...overrides,
});

export const makeApplication = (overrides: Partial<Application> = {}): Application => ({
  status: 'applied',
  note: '',
  since: '2026-12-10T10:00:00.000Z',
  updated: '2026-12-10T10:00:00.000Z',
  ...overrides,
});
