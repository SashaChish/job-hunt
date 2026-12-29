import { describe, expect, it } from 'vitest';
import { ruleSectionOf } from '@/core/schemas/boards';
import type { RuleSection, SectionValues } from '@/core/schemas/ruleSections';
import { makeDay, makeMatch } from '@/test/dayFixture';
import type { CrawlReport, CrawlStartRequest } from '@/core/schemas/crawlSchema';
import { loadDay, loadDayHeads } from '@/server/db/days';
import { readRules, ROLE_PRESETS_KEY, writeRuleSection } from '@/server/db/settings';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';
import { openRun } from '@/server/db/runs';
import { finishCrawl, startCrawl } from './index';

const database = ownTestDatabase();

const STARTED_AT = new Date('2026-12-19T10:00:00Z');
const ENDED_AT = new Date('2026-12-19T10:12:00Z');
const LEASE = '0123456789abcdef0123456789abcdef';
const gone = () => null;

const section = (id: string): RuleSection => {
  const found = ruleSectionOf(id);
  if (!found) throw new Error(`There is no section ${id}.`);
  return found;
};

const saveSection = async (id: string, values: SectionValues) => {
  const { sections } = await readRules(database.pool, OWNER_ID);
  const expected = sections.find(({ id: sectionId }) => sectionId === id)?.values ?? {};
  return writeRuleSection(database.pool, OWNER_ID, section(id), values, expected);
};

const openLeasedRun = async (now = STARTED_AT): Promise<number> => {
  const opened = await openRun(
    database.pool,
    OWNER_ID,
    { day: '2026-12-19', lease: LEASE },
    { now, processStartedAt: gone },
  );
  if (opened.kind !== 'opened') throw new Error('The run did not open.');
  return opened.runId;
};

const start = async (overrides: Partial<CrawlStartRequest> = {}, now = STARTED_AT) =>
  startCrawl(
    database.pool,
    OWNER_ID,
    { runId: await openLeasedRun(now), lease: LEASE, pid: 4242, day: '2026-12-19', ...overrides },
    now,
  );

const storeSetting = async (key: string, value: unknown): Promise<void> => {
  await database.pool.query(
    'insert into settings (user_id, key, value) values ($1, $2, $3::jsonb) on conflict (user_id, key) do update set value = excluded.value',
    [OWNER_ID, key, JSON.stringify(value)],
  );
};

const match = makeMatch().identity;
const DROP = makeDay().rejected[0];
if (DROP === undefined) throw new Error('The fixture holds a filtered-out role.');

const report: CrawlReport = {
  checked: 12,
  otherTitles: 3,
  boards: [{ name: 'No Fluff Jobs', listings: 19, fresh: 4, notes: ['a page was unreadable'] }],
  unread: [{ board: 'theprotocol.it', reason: 'HTTPError: 403' }],
  matches: [makeMatch()],
  rejected: [DROP],
  postings: {
    listed: ['nfj:1', 'nfj:3'],
    dismissed: { 'nfj:2': 'level is Mid', 'nfj:4': 'onsite' },
  },
  reportedRoles: [match, { company: 'other', tokens: ['frontend'], levels: [] }],
};

const outcomeOf = async (
  runId: number,
): Promise<{ outcome: string; detail: string; ended: Date | null; checked: number }> => {
  const { rows } = await database.pool.query<{
    outcome: string;
    detail: string;
    ended: Date | null;
    checked: number;
  }>('select outcome, detail, ended_at as ended, checked from runs where id = $1::int', [runId]);
  return rows[0];
};

const count = async (table: string): Promise<number> =>
  (await database.pool.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0].n;

describe('startCrawl', () => {
  it('opens a run and gives the rules, the memory and the last exchange rates', async () => {
    await emptyTables(database.pool);
    await storeSetting('pay', { min_monthly: 15000, keep_without_pay: true });
    await storeSetting('rules_changed_at', '2026-12-19T09:58:00.000Z');
    await storeSetting('exchange_rates', { USD: 4.01, EUR: 4.3 });
    await storeSetting(ROLE_PRESETS_KEY, { families: {}, own: [] });
    await database.pool.query(
      'insert into postings (user_id, posting_id, verdict, reason) values ($1, $2, $3, $4)',
      [OWNER_ID, 'nfj:1', 'listed', ''],
    );
    await database.pool.query(
      'insert into postings (user_id, posting_id, verdict, reason) values ($1, $2, $3, $4)',
      [OWNER_ID, 'nfj:2', 'dismissed', 'level is Mid'],
    );
    await database.pool.query(
      'insert into reported_roles (user_id, company, title_words, levels, reported_on) values ($1, $2, $3, $4, $5::date)',
      [OWNER_ID, 'netguru', 'frontend react', 'senior', '2026-12-10'],
    );

    const started = await start();

    expect(started).toEqual({
      kind: 'started',
      crawl: {
        runId: expect.any(Number),
        rules: {
          pay: { min_monthly: 15000, keep_without_pay: true },
          greenhouse: { companies: {} },
          lever: { companies: {} },
          ashby: { companies: {} },
        },
        memory: {
          postings: ['nfj:1'],
          dismissed: ['nfj:2'],
          rejudged: [],
          identities: [
            {
              company: 'netguru',
              tokens: ['frontend', 'react'],
              levels: ['senior'],
              date: '2026-12-10',
            },
          ],
        },
        exchangeRates: { USD: 4.01, EUR: 4.3 },
        isFirstRun: false,
        careerPool: { candidates: [], recheck: [] },
      },
    });
    const { rows } = await database.pool.query<{
      outcome: string;
      pid: number;
      day: string;
      started_at: Date;
      is_first_run: boolean;
    }>(
      "select outcome, pid, to_char(day, 'YYYY-MM-DD') as day, started_at, is_first_run from runs",
    );
    expect(rows).toEqual([
      {
        outcome: 'running',
        pid: 4242,
        day: '2026-12-19',
        started_at: STARTED_AT,
        is_first_run: false,
      },
    ]);
  });

  it('gives a career page the companies followed, over what its row holds, and keeps the constants it overrides', async () => {
    await emptyTables(database.pool);
    await storeSetting('lever', {
      companies: { stale: 'Stale' },
      fallback_api_urls: ['https://example.invalid'],
    });
    await database.pool.query(
      `insert into career_companies (user_id, board, token, name, state) values
         ($1, 'lever', 'swingdev', 'SwingDev', 'followed'),
         ($1, 'lever', 'proposed-one', 'Proposed', 'proposed'),
         ($1, 'ashby', 'linear', 'Linear', 'followed')`,
      [OWNER_ID],
    );

    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');

    expect(started.crawl.rules).toEqual({
      greenhouse: { companies: {} },
      lever: {
        companies: { swingdev: 'SwingDev' },
        fallback_api_urls: ['https://example.invalid'],
      },
      ashby: { companies: { linear: 'Linear' } },
    });
    expect(started.crawl.careerPool.recheck).toEqual([
      { board: 'ashby', token: 'linear' },
      { board: 'lever', token: 'proposed-one' },
      { board: 'lever', token: 'swingdev' },
    ]);
  });

  it('leaves out postings judged and roles reported more than 90 days ago, and keeps the rest', async () => {
    await emptyTables(database.pool);
    const insertPosting = (postingId: string, verdict: string, judgedAt: string) =>
      database.pool.query(
        'insert into postings (user_id, posting_id, verdict, reason, judged_at) values ($1, $2, $3, $4, $5::timestamptz)',
        [OWNER_ID, postingId, verdict, '', judgedAt],
      );
    await insertPosting('nfj:old-listed', 'listed', '2026-09-20T09:59:00Z');
    await insertPosting('nfj:old-dismissed', 'dismissed', '2026-09-20T09:59:00Z');
    await insertPosting('nfj:new-listed', 'listed', '2026-09-20T10:01:00Z');
    await insertPosting('nfj:new-dismissed', 'dismissed', '2026-12-18T10:00:00Z');
    const insertRole = (company: string, reportedOn: string) =>
      database.pool.query(
        "insert into reported_roles (user_id, company, title_words, levels, reported_on) values ($1, $2, 'frontend', 'senior', $3::date)",
        [OWNER_ID, company, reportedOn],
      );
    await insertRole('old', '2026-09-20');
    await insertRole('new', '2026-09-21');

    const started = await start();

    if (started.kind !== 'started') throw new Error('The crawl did not start.');
    expect(started.crawl.memory.postings).toEqual(['nfj:new-listed']);
    expect(started.crawl.memory.dismissed).toEqual(['nfj:new-dismissed']);
    expect(started.crawl.memory.rejudged).toEqual([]);
    expect(started.crawl.memory.identities.map(({ company }) => company)).toEqual(['new']);
    expect(await count('postings')).toBe(4);
    expect(await count('reported_roles')).toBe(2);
  });

  it('sends again a posting dismissed before the rules last changed, and only that one', async () => {
    await emptyTables(database.pool);
    await storeSetting('rules_changed_at', '2026-12-18T10:00:00.000Z');
    const insertPosting = (postingId: string, verdict: string, judgedAt: string) =>
      database.pool.query(
        'insert into postings (user_id, posting_id, verdict, reason, judged_at) values ($1, $2, $3, $4, $5::timestamptz)',
        [OWNER_ID, postingId, verdict, '', judgedAt],
      );
    await insertPosting('jj:dismissed-before', 'dismissed', '2026-12-18T09:59:00Z');
    await insertPosting('jj:dismissed-after', 'dismissed', '2026-12-18T10:01:00Z');
    await insertPosting('jj:listed-before', 'listed', '2026-12-18T09:00:00Z');

    const started = await start();

    if (started.kind !== 'started') throw new Error('The crawl did not start.');
    expect(started.crawl.memory.dismissed).toEqual(['jj:dismissed-after']);
    expect(started.crawl.memory.rejudged).toEqual(['jj:dismissed-before']);
    expect(started.crawl.memory.postings).toEqual(['jj:listed-before']);
  });

  it('a save of the rules opens what was dismissed before it', async () => {
    await emptyTables(database.pool);
    await database.pool.query(
      "insert into postings (user_id, posting_id, verdict, reason, judged_at) values ($1, 'jj:old', 'dismissed', 'level is Mid', now() - interval '1 hour'), ($1, 'jj:recent', 'dismissed', 'onsite', now() + interval '1 hour')",
      [OWNER_ID],
    );
    const before = await start();
    if (before.kind !== 'started') throw new Error('The crawl did not start.');
    expect(before.crawl.memory.dismissed).toEqual(['jj:old', 'jj:recent']);
    expect(before.crawl.memory.rejudged).toEqual([]);

    await saveSection('level', {
      'level.accepted': ['mid', 'senior'],
      'level.max_years_asked': 6,
    });
    const after = await start({ pid: 4343 }, ENDED_AT);
    if (after.kind !== 'started') throw new Error('The second crawl did not start.');

    expect(after.crawl.memory.dismissed).toEqual(['jj:recent']);
    expect(after.crawl.memory.rejudged).toEqual(['jj:old']);
  });

  it('is a first run when nothing was judged before', async () => {
    await emptyTables(database.pool);

    const started = await start();

    expect(started.kind === 'started' && started.crawl.isFirstRun).toBe(true);
    expect((await database.pool.query('select is_first_run from runs')).rows).toEqual([
      { is_first_run: true },
    ]);
  });

  it('refuses a claim with another lease, of an unknown run, or of a run claimed already', async () => {
    await emptyTables(database.pool);
    const runId = await openLeasedRun();
    const claim = (request: Partial<CrawlStartRequest>) =>
      startCrawl(
        database.pool,
        OWNER_ID,
        { runId, lease: LEASE, pid: 4242, day: '2026-12-19', ...request },
        STARTED_AT,
      );

    expect(await claim({ lease: 'another dashboard' })).toEqual({ kind: 'not leased' });
    expect(await claim({ runId: runId + 1000 })).toEqual({ kind: 'unknown' });
    expect((await claim({})).kind).toBe('started');
    expect(await claim({})).toEqual({ kind: 'claimed' });
    expect(await count('runs')).toBe(1);
  });

  it('refuses a claim of a run that was stored without a lease', async () => {
    await emptyTables(database.pool);
    const { rows } = await database.pool.query<{ id: number }>(
      "insert into runs (user_id, day, started_at, outcome) values ($1, '2026-12-19', now(), 'starting') returning id",
      [OWNER_ID],
    );

    expect(
      await startCrawl(
        database.pool,
        OWNER_ID,
        { runId: rows[0].id, lease: LEASE, pid: 4242, day: '2026-12-19' },
        STARTED_AT,
      ),
    ).toEqual({ kind: 'not leased' });
  });
});

describe('finishCrawl', () => {
  it("stores how a run ended and what it found, and the day reads as the script's report", async () => {
    await emptyTables(database.pool);
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');

    const finished = await finishCrawl(
      database.pool,
      OWNER_ID,
      {
        runId: started.crawl.runId,
        lease: LEASE,
        outcome: 'ok',
        detail: '2 new matches',
        report,
        exchangeRates: { USD: 4.02 },
      },
      ENDED_AT,
    );

    expect(finished).toBe('stored');
    expect(await outcomeOf(started.crawl.runId)).toEqual({
      outcome: 'ok',
      detail: '2 new matches',
      ended: ENDED_AT,
      checked: 12,
    });
    const day = (await loadDay(database.pool, OWNER_ID, '2026-12-19'))?.day;
    expect(day).toMatchObject({
      date: '2026-12-19',
      matches: [makeMatch()],
      rejected: [DROP],
      checked: 12,
      other_titles: 3,
      first_run: true,
    });
    expect(day?.boards).toEqual([
      { name: 'No Fluff Jobs', listings: 19, fresh: 4, notes: ['a page was unreadable'] },
    ]);
    expect(day?.unread).toEqual([{ board: 'theprotocol.it', reason: 'HTTPError: 403' }]);
    const postings = await database.pool.query(
      'select posting_id, verdict, reason from postings order by posting_id',
    );
    expect(postings.rows).toEqual([
      { posting_id: 'nfj:1', verdict: 'listed', reason: '' },
      { posting_id: 'nfj:2', verdict: 'dismissed', reason: 'level is Mid' },
      { posting_id: 'nfj:3', verdict: 'listed', reason: '' },
      { posting_id: 'nfj:4', verdict: 'dismissed', reason: 'onsite' },
    ]);
    const reported = await database.pool.query(
      "select company, title_words, levels, to_char(reported_on, 'YYYY-MM-DD') as reported_on from reported_roles order by company",
    );
    expect(reported.rows).toEqual([
      {
        company: 'netguru',
        title_words: 'frontend react',
        levels: 'senior',
        reported_on: '2026-12-19',
      },
      { company: 'other', title_words: 'frontend', levels: '', reported_on: '2026-12-19' },
    ]);
    expect(
      (await database.pool.query("select value from settings where key = 'exchange_rates'")).rows,
    ).toEqual([{ value: { USD: 4.02 } }]);
  });

  it('stores the career pages a run found and checked with its report', async () => {
    await emptyTables(database.pool);
    await database.pool.query(
      "insert into career_companies (user_id, board, token, name, state) values ($1, 'greenhouse', 'gitlab', 'GitLab', 'followed')",
      [OWNER_ID],
    );
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');

    await finishCrawl(
      database.pool,
      OWNER_ID,
      {
        runId: started.crawl.runId,
        lease: LEASE,
        outcome: 'ok',
        detail: 'No new matches.',
        report: {
          ...report,
          careerPages: {
            probed: ['Docplanner'],
            found: [
              {
                board: 'ashby',
                token: 'docplanner',
                company: 'Docplanner',
                seenOn: 'JustJoin.it',
                openRoles: 8,
                fittingRoles: 3,
              },
            ],
            checked: [
              {
                board: 'greenhouse',
                token: 'gitlab',
                openRoles: 12,
                fittingRoles: 2,
                isGone: false,
              },
            ],
          },
        },
      },
      ENDED_AT,
    );

    const { rows } = await database.pool.query(
      'select board, token, state, open_roles, fitting_roles, checked_at from career_companies order by board',
    );
    expect(rows).toEqual([
      {
        board: 'ashby',
        token: 'docplanner',
        state: 'proposed',
        open_roles: 8,
        fitting_roles: 3,
        checked_at: ENDED_AT,
      },
      {
        board: 'greenhouse',
        token: 'gitlab',
        state: 'followed',
        open_roles: 12,
        fitting_roles: 2,
        checked_at: ENDED_AT,
      },
    ]);
    expect(await count('career_probes')).toBe(1);
  });

  it('refreshes judged_at of a posting judged again, and leaves the verdict of the others', async () => {
    await emptyTables(database.pool);
    await database.pool.query(
      "insert into postings (user_id, posting_id, verdict, reason, judged_at) values ($1, 'nfj:1', 'dismissed', 'old reason', now() - interval '100 days'), ($1, 'nfj:9', 'listed', '', now() - interval '100 days')",
      [OWNER_ID],
    );
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');

    await finishCrawl(
      database.pool,
      OWNER_ID,
      { runId: started.crawl.runId, lease: LEASE, outcome: 'ok', detail: '', report },
      ENDED_AT,
    );

    const { rows } = await database.pool.query<{ posting_id: string; is_fresh: boolean }>(
      "select posting_id, judged_at > now() - interval '1 minute' as is_fresh from postings order by posting_id",
    );
    expect(rows).toEqual([
      { posting_id: 'nfj:1', is_fresh: true },
      { posting_id: 'nfj:2', is_fresh: true },
      { posting_id: 'nfj:3', is_fresh: true },
      { posting_id: 'nfj:4', is_fresh: true },
      { posting_id: 'nfj:9', is_fresh: false },
    ]);
  });

  it('stores a report that names one posting twice, as listed, and a board unread twice once', async () => {
    await emptyTables(database.pool);
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');

    const finished = await finishCrawl(
      database.pool,
      OWNER_ID,
      {
        runId: started.crawl.runId,
        lease: LEASE,
        outcome: 'ok',
        detail: '',
        report: {
          ...report,
          unread: [...report.unread, ...report.unread],
          postings: { listed: ['jj:1', 'jj:1', 'nfj:2'], dismissed: { 'nfj:2': 'level is Mid' } },
        },
      },
      ENDED_AT,
    );

    expect(finished).toBe('stored');
    const { rows } = await database.pool.query<{ posting_id: string; verdict: string }>(
      'select posting_id, verdict from postings order by posting_id',
    );
    expect(rows).toEqual([
      { posting_id: 'jj:1', verdict: 'listed' },
      { posting_id: 'nfj:2', verdict: 'listed' },
    ]);
    expect(await count('run_unread')).toBe(1);
  });

  it('judges again on the next run what it dropped under rules that were changed while it ran', async () => {
    await emptyTables(database.pool);
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');
    await saveSection('level', {
      'level.accepted': ['mid', 'senior'],
      'level.max_years_asked': 6,
    });

    await finishCrawl(
      database.pool,
      OWNER_ID,
      { runId: started.crawl.runId, lease: LEASE, outcome: 'ok', detail: '', report },
      ENDED_AT,
    );
    const next = await start({}, ENDED_AT);

    if (next.kind !== 'started') throw new Error('The next crawl did not start.');
    expect(next.crawl.memory.rejudged.toSorted()).toEqual(['nfj:2', 'nfj:4']);
    expect(next.crawl.memory.dismissed).toEqual([]);
  });

  it("refuses a report whose lease is not the run's, and stores nothing of it", async () => {
    await emptyTables(database.pool);
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');

    expect(
      await finishCrawl(
        database.pool,
        OWNER_ID,
        {
          runId: started.crawl.runId,
          lease: 'another dashboard',
          outcome: 'ok',
          detail: '',
          report,
        },
        ENDED_AT,
      ),
    ).toBe('not leased');
    expect(await count('matches')).toBe(0);
    expect((await outcomeOf(started.crawl.runId)).outcome).toBe('running');
  });

  it('closes a run that stopped before it found anything, and stores nothing else', async () => {
    await emptyTables(database.pool);
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');

    const finished = await finishCrawl(
      database.pool,
      OWNER_ID,
      {
        runId: started.crawl.runId,
        lease: LEASE,
        outcome: 'failed',
        detail: 'every board is switched off',
      },
      ENDED_AT,
    );

    expect(finished).toBe('stored');
    expect(await outcomeOf(started.crawl.runId)).toEqual({
      outcome: 'failed',
      detail: 'every board is switched off',
      ended: ENDED_AT,
      checked: 0,
    });
    expect(await loadDayHeads(database.pool, OWNER_ID)).toEqual({ days: [], dayProblems: [] });
    expect(await count('matches')).toBe(0);
    expect(await count('postings')).toBe(0);
  });

  it('keeps that the Mac slept during a run the script had to leave, and that it did not in one stopped otherwise', async () => {
    await emptyTables(database.pool);
    const cut = await start();
    if (cut.kind !== 'started') throw new Error('The crawl did not start.');

    expect(
      await finishCrawl(
        database.pool,
        OWNER_ID,
        {
          runId: cut.crawl.runId,
          lease: LEASE,
          outcome: 'interrupted',
          detail: 'the Mac slept for 6 h 58 min during the run',
          slept: true,
        },
        ENDED_AT,
      ),
    ).toBe('stored');
    const stopped = await start();
    if (stopped.kind !== 'started') throw new Error('The crawl did not start.');
    await finishCrawl(
      database.pool,
      OWNER_ID,
      {
        runId: stopped.crawl.runId,
        lease: LEASE,
        outcome: 'interrupted',
        detail: 'stopped by SIGTERM',
      },
      ENDED_AT,
    );

    const { rows } = await database.pool.query(
      'select outcome, detail, slept from runs order by id',
    );
    expect(rows).toEqual([
      {
        outcome: 'interrupted',
        detail: 'the Mac slept for 6 h 58 min during the run',
        slept: true,
      },
      { outcome: 'interrupted', detail: 'stopped by SIGTERM', slept: false },
    ]);
  });

  it('leaves an unknown run and a run that was closed already as they are', async () => {
    await emptyTables(database.pool);
    const started = await start();
    if (started.kind !== 'started') throw new Error('The crawl did not start.');
    await finishCrawl(
      database.pool,
      OWNER_ID,
      { runId: started.crawl.runId, lease: LEASE, outcome: 'ok', detail: '', report },
      ENDED_AT,
    );

    expect(
      await finishCrawl(
        database.pool,
        OWNER_ID,
        { runId: started.crawl.runId + 1000, lease: LEASE, outcome: 'failed', detail: '' },
        ENDED_AT,
      ),
    ).toBe('unknown');
    expect(
      await finishCrawl(
        database.pool,
        OWNER_ID,
        { runId: started.crawl.runId, lease: LEASE, outcome: 'ok', detail: '', report },
        ENDED_AT,
      ),
    ).toBe('closed');
    expect(await count('matches')).toBe(report.matches.length);
    expect(await count('postings')).toBe(4);
  });
});
