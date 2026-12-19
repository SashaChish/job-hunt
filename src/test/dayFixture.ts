import type { Application } from '@/core/schemas/applicationSchema';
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

export const makeRunRecord = (overrides: Partial<RunRecord> = {}): RunRecord => ({
  started_at: '2026-12-15T13:54:10+01:00',
  pid: 4242,
  ended_at: '2026-12-15T13:56:02+01:00',
  outcome: 'ok',
  detail: 'No new matches. 668 new postings checked.',
  ...overrides,
});

/** The search rules with every key the Settings page edits and a few of the keys it leaves alone. */
export const makeScriptConfig = (
  overrides: Record<string, unknown> = {},
): Record<string, unknown> => ({
  nofluffjobs: {
    search_url: 'https://nofluffjobs.com/pl',
    max_result_pages: 5,
    categories: ['frontend'],
  },
  justjoin: {
    api_url: 'https://justjoin.it/api/candidate-api/offers',
    categories: ['javascript'],
    lookback_days: 10,
  },
  onlyfrontendjobs: { feed_url: 'https://www.onlyfrontendjobs.com/feed.xml' },
  solidjobs: {
    api_url: 'https://solid.jobs/public-api/offers/IT',
    category: 'Developer',
    page_size: 500,
  },
  bulldogjob: {
    listing_url: 'https://bulldogjob.pl/companies/jobs/s',
    levels: ['senior', 'lead'],
    page_size: 50,
  },
  pracuj: {
    search_url: 'https://www.pracuj.pl/praca',
    keywords: ['senior frontend'],
    page_size: 50,
  },
  theprotocol: {
    search_url: 'https://theprotocol.it/praca',
    keywords: ['frontend developer'],
    max_pages: 4,
  },
  luxoft: { listing_url: 'https://career.luxoft.com/jobs', keywords: ['React'], page_size: 100 },
  eligible_location_words: ['poland', 'europe', 'worldwide'],
  max_posting_age_days: 10,
  career_pages: {
    greenhouse: {
      api_url: 'https://boards-api.greenhouse.io/v1/boards',
      companies: { boxinc: 'Box' },
    },
  },
  exchange_rates_url: 'https://api.nbp.pl/api/exchangerates/tables/a/?format=json',
  seniorities: ['Senior', 'Lead', 'Expert'],
  senior_title_words: ['senior', 'lead'],
  junior_title_words: ['junior', 'mid'],
  hybrid_cities: ['Kraków', 'Krakow'],
  accepted_languages: ['en', 'uk', 'ua', 'ru'],
  other_language_names: ['polish', 'german'],
  other_language_title_stems: ['niemieck', 'francusk'],
  reject_ads_in_polish: true,
  salary_min_monthly: 14000,
  min_listings_expected: { 'No Fluff Jobs': 10 },
  mid_level_without_salary: true,
  required_years_min: 3,
  required_years_max: 6,
  required_title_words_any: ['frontend', 'react'],
  excluded_title_words: ['intern', 'angular'],
  core_title_words: ['react', 'next'],
  core_stack: ['React', 'Next.js'],
  stacks_not_on_cv: ['Angular', 'Vue'],
  cv_skills: ['HTML', 'CSS', 'React'],
  ignored_musts: ['communication skills'],
  skill_aliases: { 'react.js': 'react' },
  ...overrides,
});
