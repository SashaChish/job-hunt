import type { StatusEntry } from '@/core/domain/followUp';
import type { Day, Match } from '@/core/schemas/daySchema';
import type { RunRecord } from '@/core/schemas/runSchema';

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
  rejected: [
    {
      source: 'Ashby',
      title: 'Mid Frontend Engineer',
      company: 'Trading212',
      contracts: [],
      reason: 'level is Mid',
      url: 'https://example.com/mid',
    },
  ],
  other_titles: 10,
  checked: 100,
  boards: [{ name: 'JustJoin.it', listings: 50, fresh: 9, notes: [] }],
  warnings: [],
  unread: [{ board: 'theprotocol.it', reason: '403' }],
  updated: '13:56',
  ...overrides,
});

export const makeApplication = (overrides: Partial<StatusEntry> = {}): StatusEntry => ({
  status: 'applied',
  note: '',
  since: '2026-12-10T10:00:00.000Z',
  updated: '2026-12-10T10:00:00.000Z',
  ...overrides,
});

export const makeRunRecord = (overrides: Partial<RunRecord> = {}): RunRecord => ({
  started_at: '2026-12-15T13:54:10+01:00',
  pid: 4242,
  ended_at: '2026-12-15T13:56:02+01:00',
  outcome: 'ok',
  detail: 'No new matches. 668 new postings checked.',
  ...overrides,
});

/** The search rules with every key the Settings page edits: one row per board that has settings, one per section. */
export const makeScriptConfig = (
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  nofluffjobs: { categories: ['frontend'] },
  justjoin: { categories: ['javascript'] },
  solidjobs: { categories: ['Developer'] },
  pracuj: { keywords: ['senior frontend'] },
  theprotocol: { keywords: ['frontend developer'] },
  luxoft: { keywords: ['React'] },
  greenhouse: { companies: { boxinc: 'Box' } },
  lever: { companies: { swingdev: 'SwingDev' } },
  ashby: { companies: { clickup: 'ClickUp' } },
  role: {
    titles_any: ['frontend', 'react'],
    titles_none: ['intern', 'angular'],
    skills_core: ['React', 'Next.js'],
    skills_other: ['Angular', 'Vue'],
  },
  location: {
    remote_regions: ['poland', 'europe', 'worldwide'],
    remote_words: [],
    hybrid_cities: ['Kraków'],
    onsite_cities: [],
  },
  pay: { min_monthly: 14000, keep_without_pay: true },
  level: { accepted: ['mid', 'senior', 'lead'], max_years_asked: 6 },
  languages: { spoken: ['en', 'uk', 'ru'] },
  cv: { skills: ['HTML', 'CSS', 'React'] },
  freshness: { max_days: 10 },
  companies: { excluded: [] },
  disabled_boards: [],
  ...overrides,
});
