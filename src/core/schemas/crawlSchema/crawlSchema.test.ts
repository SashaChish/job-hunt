import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolvePythonPath } from '@/server/crawl/commands';
import { makeDay } from '@/test/dayFixture';
import {
  crawlResultRequestSchema,
  crawlStartRequestSchema,
  crawlStartResponseSchema,
} from './index';

const SCRIPT_DIR = join(DASHBOARD_DIR, 'script');
const PYTHON_TIMEOUT_MS = 10000;

const bodyFromScript = (statements: string, input?: string): unknown => {
  const output = execFileSync(
    resolvePythonPath(),
    ['-c', `import json, sys, crawl_api\n${statements}`],
    {
      cwd: SCRIPT_DIR,
      encoding: 'utf8',
      input,
      timeout: PYTHON_TIMEOUT_MS,
    },
  );
  return JSON.parse(output.trim());
};

const day = makeDay();
const report = {
  checked: day.checked,
  otherTitles: day.other_titles,
  boards: day.boards,
  unread: [{ board: 'theprotocol.it', reason: 'HTTPError: 403' }],
  matches: day.matches,
  rejected: day.rejected,
  postings: { listed: ['nfj:1', 'nfj:3'], dismissed: { 'nfj:2': 'level is Mid' } },
  reportedRoles: [
    ...day.matches.map(({ identity }) => identity),
    { company: 'other', tokens: ['frontend'], levels: [] },
  ],
};

describe('what the script sends', () => {
  it('starts a run in the shape the dashboard asks for', () => {
    const parsed = crawlStartRequestSchema.parse(
      bodyFromScript(
        'print(json.dumps(crawl_api.start_body(12, "0123456789abcdef0123456789abcdef", 4242, "2026-12-19")))',
      ),
    );

    expect(parsed).toEqual({
      runId: 12,
      lease: '0123456789abcdef0123456789abcdef',
      pid: 4242,
      day: '2026-12-19',
    });
  });

  it('ends a run that found something with its report under a key of its own', () => {
    const parsed = crawlResultRequestSchema.parse(
      bodyFromScript(
        'report = json.load(sys.stdin)\nprint(json.dumps(crawl_api.result_body(12, "lease", "ok", "2 new matches", report, {"USD": 4.02})))',
        JSON.stringify(report),
      ),
    );

    if (parsed.outcome !== 'ok') throw new Error('The run did not end well.');
    expect(parsed.report).toMatchObject({
      checked: day.checked,
      otherTitles: day.other_titles,
      matches: day.matches,
      rejected: day.rejected,
    });
    expect(parsed.report?.unread).toEqual([{ board: 'theprotocol.it', reason: 'HTTPError: 403' }]);
    expect(parsed.report?.postings).toEqual(report.postings);
    expect(parsed.exchangeRates).toEqual({ USD: 4.02 });
  });

  it('ends a run that found nothing with how it ended alone', () => {
    const parsed = crawlResultRequestSchema.parse(
      bodyFromScript(
        'print(json.dumps(crawl_api.result_body(12, "lease", "failed", "every board is switched off")))',
      ),
    );

    expect(parsed).toEqual({
      runId: 12,
      lease: 'lease',
      outcome: 'failed',
      detail: 'every board is switched off',
    });
  });

  it('ends a run the Mac put to sleep with that said beside how it ended, and says it at no other end', () => {
    const parsed = crawlResultRequestSchema.parse(
      bodyFromScript(
        'print(json.dumps(crawl_api.result_body(12, "lease", "interrupted", "the Mac slept for 6 h 58 min during the run", slept=True)))',
      ),
    );

    expect(parsed).toEqual({
      runId: 12,
      lease: 'lease',
      outcome: 'interrupted',
      detail: 'the Mac slept for 6 h 58 min during the run',
      slept: true,
    });
    expect(
      crawlResultRequestSchema.parse({
        runId: 12,
        lease: 'lease',
        outcome: 'interrupted',
        detail: '',
      }),
    ).not.toHaveProperty('slept');
  });

  it('reads no report beside an outcome that is not ok, and refuses an ok without one', () => {
    expect(
      crawlResultRequestSchema.parse({
        runId: 12,
        lease: 'lease',
        outcome: 'failed',
        detail: '',
        report,
      }),
    ).not.toHaveProperty('report');
    expect(
      crawlResultRequestSchema.safeParse({ runId: 12, lease: 'lease', outcome: 'ok', detail: '' })
        .success,
    ).toBe(false);
  });

  it('builds the memory of a run from a start response: a posting is either known or judged again', () => {
    const response = crawlStartResponseSchema.parse({
      runId: 7,
      rules: {},
      memory: {
        postings: ['nfj:1'],
        identities: [
          { company: 'netguru', tokens: ['frontend'], levels: ['senior'], date: '2026-12-10' },
        ],
        dismissed: ['nfj:2', 'nfj:4'],
        rejudged: ['nfj:5'],
      },
      exchangeRates: {},
      isFirstRun: false,
      careerPool: { candidates: [], recheck: [] },
    });

    const built = bodyFromScript(
      [
        'import find_jobs',
        'start = json.load(sys.stdin)',
        'memory = find_jobs.memory_from(start["memory"])',
        'print(json.dumps(dict(known=sorted(memory["known"]), identities=memory["identities"], rejudged=sorted(memory["rejudged"]))))',
      ].join('\n'),
      JSON.stringify(response),
    );

    expect(built).toEqual({
      known: ['nfj:1', 'nfj:2', 'nfj:4'],
      identities: response.memory.identities,
      rejudged: ['nfj:5'],
    });
  });

  it('refuses a start response that does not say which postings are judged again', () => {
    const memory = {
      postings: [],
      identities: [],
      dismissed: [],
    };

    expect(
      crawlStartResponseSchema.safeParse({
        runId: 7,
        rules: {},
        memory: { ...memory, rejudged: [] },
        exchangeRates: {},
        isFirstRun: false,
        careerPool: { candidates: [], recheck: [] },
      }).success,
    ).toBe(true);
    expect(
      crawlStartResponseSchema.safeParse({
        runId: 7,
        rules: {},
        memory,
        exchangeRates: {},
        isFirstRun: false,
        careerPool: { candidates: [], recheck: [] },
      }).success,
    ).toBe(false);
  });

  it('reports the career pages a run refreshed in the shape the dashboard stores', () => {
    const careerPool = {
      candidates: [{ company: 'Docplanner sp. z o.o.', seenOn: 'JustJoin.it' }],
      recheck: [{ board: 'lever', token: 'swingdev' }],
    };
    const parsed = crawlResultRequestSchema.parse(
      bodyFromScript(
        [
          'import career_pool',
          'pool = json.load(sys.stdin)',
          'career_pool.POOL_PAUSE_SECONDS = 0',
          'pages = {("ashby", "docplanner"): (8, 3), ("lever", "swingdev"): None}',
          'career_pool.check_page = lambda kind, token, config: pages.get((kind, token))',
          'report = {"checked": 0, "otherTitles": 0, "boards": [], "unread": [], "matches": [], "rejected": [], "postings": {"listed": [], "dismissed": {}}, "reportedRoles": []}',
          'report["careerPages"] = career_pool.refresh_pool(pool, {}, float("inf"))',
          'print(json.dumps(crawl_api.result_body(12, "lease", "ok", "No new matches.", report)))',
        ].join('\n'),
        JSON.stringify(careerPool),
      ),
    );

    if (parsed.outcome !== 'ok') throw new Error('The run did not end well.');
    expect(parsed.report.careerPages).toEqual({
      probed: ['Docplanner sp. z o.o.'],
      found: [
        {
          board: 'ashby',
          token: 'docplanner',
          company: 'Docplanner sp. z o.o.',
          seenOn: 'JustJoin.it',
          openRoles: 8,
          fittingRoles: 3,
        },
      ],
      checked: [{ board: 'lever', token: 'swingdev', openRoles: 0, fittingRoles: 0, isGone: true }],
    });
  });
});

describe('the addresses a report brings', () => {
  it('keeps only the links that are web addresses', () => {
    const [match] = day.matches;
    const [drop] = day.rejected;
    if (match === undefined || drop === undefined)
      throw new Error('The fixture holds a match and a drop.');

    const parsed = crawlResultRequestSchema.parse({
      runId: 12,
      lease: 'lease',
      outcome: 'ok',
      detail: '',
      report: {
        ...report,
        matches: [
          {
            ...match,
            links: [
              ['Ashby', "javascript:fetch('/api/settings')"],
              ['No Fluff Jobs', 'https://nofluffjobs.com/pl/job/1'],
            ],
          },
        ],
        rejected: [{ ...drop, url: 'data:text/html,<b>hi</b>' }],
      },
    });

    if (parsed.outcome !== 'ok') throw new Error('The run did not end well.');
    expect(parsed.report.matches[0]?.links).toEqual([
      ['No Fluff Jobs', 'https://nofluffjobs.com/pl/job/1'],
    ]);
    expect(parsed.report.rejected[0]?.url).toBeNull();
  });
});

describe('the day of a crawl', () => {
  it.each(['2026-02-30', '2026-13-01', '26-12-19', 'today'])('refuses %s', (day) => {
    expect(
      crawlStartRequestSchema.safeParse({ runId: 1, lease: 'lease', pid: 1, day }).success,
    ).toBe(false);
  });

  it('accepts a calendar date', () => {
    expect(
      crawlStartRequestSchema.safeParse({ runId: 1, lease: 'lease', pid: 1, day: '2026-02-28' })
        .success,
    ).toBe(true);
  });
});
