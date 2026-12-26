import type { Pool } from 'pg';
import { z } from 'zod';
import { CRAWL_MEMORY_DAYS } from '@/core/constants/crawl';
import { runStateOf, type RunContext } from '@/core/domain/scriptRun';
import {
  crawlStartResponseSchema,
  type CrawlResultRequest,
  type CrawlStartRequest,
  type CrawlStartResponse,
} from '@/core/schemas/crawlSchema';
import type { RunRecord } from '@/core/schemas/runSchema';
import { inTransaction } from '@/server/db/database';
import { RULES_CHANGED_KEY } from '@/server/db/settings';

/** The settings row that keeps the exchange rates the script fetched last. It is not a rule. */
const EXCHANGE_RATES_KEY = 'exchange_rates';
/** The settings rows a crawl is not sent as rules. */
const NOT_RULE_KEYS: readonly string[] = [EXCHANGE_RATES_KEY, RULES_CHANGED_KEY];
const INTERRUPTED_DETAIL = 'the process was killed or the Mac was restarted';
const LISTED = 'listed';
const DISMISSED = 'dismissed';

const settingRowSchema = z.object({ key: z.string(), value: z.unknown() });
const ratesSchema = z.record(z.string(), z.number());
const postingRowSchema = z.object({
  posting_id: z.string(),
  verdict: z.string(),
  judged_after_change: z.boolean(),
});
const reportedRoleRowSchema = z.object({
  company: z.string(),
  title_words: z.string(),
  levels: z.string(),
  reported_on: z.string(),
});
const openRunRowSchema = z.object({
  pid: z.number().int().positive(),
  started_at: z.date(),
  ended_at: z.date().nullable(),
});
const storedRunRowSchema = z.object({ outcome: z.string() });

const words = (joined: string): string[] => (joined === '' ? [] : joined.split(' '));

/**
 * The postings judged in the memory window. One is "judged after the change" when it was judged since the search
 * rules last changed; both times come from the clock of the database.
 */
const JUDGED_POSTINGS_SQL = `select posting_id, verdict,
  judged_at > coalesce(
    (select (value #>> '{}')::timestamptz from settings where user_id = $1 and key = $4), '-infinity'
  ) as judged_after_change
  from postings where user_id = $1 and judged_at > $2::timestamptz - make_interval(days => $3::int)`;

const openRecord = ({
  pid,
  started_at,
  ended_at,
}: z.infer<typeof openRunRowSchema>): RunRecord => ({
  pid,
  started_at: started_at.toISOString(),
  ended_at: ended_at === null ? '' : ended_at.toISOString(),
  outcome: 'running',
  detail: '',
});

export type CrawlStart =
  { readonly kind: 'started'; readonly crawl: CrawlStartResponse } | { readonly kind: 'conflict' };

/**
 * Opens the record of a run and says what the script needs: the rules, the postings judged and the roles reported in
 * the last CRAWL_MEMORY_DAYS days, and the last exchange rates. A posting dismissed before the search rules last
 * changed is sent as rejudged, not as dismissed, so the run judges it again. One run at a time: a record still open
 * whose process exists is a run that is going on. Any other open record was left behind by a process that is gone,
 * and is closed as interrupted.
 */
export const startCrawl = async (
  pool: Pool,
  userId: string,
  { pid, day }: CrawlStartRequest,
  context: RunContext,
): Promise<CrawlStart> =>
  inTransaction(pool, async (client) => {
    const open = z
      .array(openRunRowSchema)
      .parse(
        (
          await client.query(
            "select pid, started_at, ended_at from runs where user_id = $1 and outcome = 'running' order by id for update",
            [userId],
          )
        ).rows,
      );
    if (open.some((record) => runStateOf(openRecord(record), context) === 'running'))
      return { kind: 'conflict' };
    await client.query(
      "update runs set outcome = 'interrupted', detail = $2, ended_at = $3 where user_id = $1 and outcome = 'running'",
      [userId, INTERRUPTED_DETAIL, context.now],
    );

    const settings = z
      .array(settingRowSchema)
      .parse(
        (await client.query('select key, value from settings where user_id = $1', [userId])).rows,
      );
    const postings = z
      .array(postingRowSchema)
      .parse(
        (
          await client.query(JUDGED_POSTINGS_SQL, [
            userId,
            context.now,
            CRAWL_MEMORY_DAYS,
            RULES_CHANGED_KEY,
          ])
        ).rows,
      );
    const reported = z
      .array(reportedRoleRowSchema)
      .parse(
        (
          await client.query(
            'select company, title_words, levels, reported_on from reported_roles where user_id = $1 and reported_on > $2::date - $3::int order by id',
            [userId, day, CRAWL_MEMORY_DAYS],
          )
        ).rows,
      );

    const isFirstRun = postings.length === 0 && reported.length === 0;
    const run = z
      .array(z.object({ id: z.number().int() }))
      .parse(
        (
          await client.query(
            "insert into runs (user_id, day, started_at, pid, outcome, detail, is_first_run) values ($1, $2::date, $3, $4, 'running', '', $5) returning id",
            [userId, day, context.now, pid, isFirstRun],
          )
        ).rows,
      );
    const cached = ratesSchema.safeParse(
      settings.find(({ key }) => key === EXCHANGE_RATES_KEY)?.value,
    );
    const dismissed = postings.filter(({ verdict }) => verdict === DISMISSED);
    const idsOf = (judgedAfterChange: boolean): string[] =>
      dismissed
        .filter(({ judged_after_change }) => judged_after_change === judgedAfterChange)
        .map(({ posting_id }) => posting_id);
    return {
      kind: 'started',
      crawl: crawlStartResponseSchema.parse({
        runId: run[0].id,
        rules: Object.fromEntries(
          settings
            .filter(({ key }) => !NOT_RULE_KEYS.includes(key))
            .map(({ key, value }): [string, unknown] => [key, value]),
        ),
        memory: {
          postings: postings
            .filter(({ verdict }) => verdict === LISTED)
            .map(({ posting_id }) => posting_id),
          identities: reported.map(({ company, title_words, levels, reported_on }) => ({
            company,
            tokens: words(title_words),
            levels: words(levels),
            date: reported_on,
          })),
          dismissed: idsOf(true),
          rejudged: idsOf(false),
        },
        exchangeRates: cached.success ? cached.data : {},
        isFirstRun,
      }),
    };
  });

export type CrawlFinish = 'stored' | 'unknown' | 'closed';

/** Stores how a run ended, and what it found, in one transaction. A run that is unknown, or was closed already, is left as it is. */
export const finishCrawl = async (
  pool: Pool,
  userId: string,
  result: CrawlResultRequest,
  now: Date,
): Promise<CrawlFinish> =>
  inTransaction(pool, async (client) => {
    const runId = result.runId;
    const stored = z
      .array(storedRunRowSchema)
      .parse(
        (
          await client.query('select outcome from runs where id = $1 and user_id = $2 for update', [
            runId,
            userId,
          ])
        ).rows,
      );
    const outcome = stored[0]?.outcome;
    if (outcome === undefined) return 'unknown';
    if (outcome !== 'running') return 'closed';

    const { report } = result;
    await client.query(
      'update runs set outcome = $3, detail = $4, ended_at = $5, checked = $6, other_titles = $7 where id = $1 and user_id = $2',
      [
        runId,
        userId,
        result.outcome,
        result.detail,
        now,
        report?.checked ?? 0,
        report?.otherTitles ?? 0,
      ],
    );

    if (report !== undefined) {
      await client.query(
        `insert into run_boards (run_id, name, listings, fresh, notes)
         select $1, name, listings, fresh, notes from jsonb_to_recordset($2::jsonb) as board (name text, listings integer, fresh integer, notes jsonb)`,
        [runId, JSON.stringify(report.boards)],
      );
      await client.query(
        `insert into run_unread (run_id, board, reason)
         select $1, board, reason from jsonb_to_recordset($2::jsonb) as unread (board text, reason text)
         on conflict (run_id, board) do nothing`,
        [runId, JSON.stringify(report.unread)],
      );
      await client.query(
        'insert into matches (run_id, position, entry) select $1, ordinality - 1, value from jsonb_array_elements($2::jsonb) with ordinality',
        [runId, JSON.stringify(report.matches)],
      );
      await client.query(
        'insert into rejections (run_id, position, entry) select $1, ordinality - 1, value from jsonb_array_elements($2::jsonb) with ordinality',
        [runId, JSON.stringify(report.rejected)],
      );
      const dismissed = Object.entries(report.postings.dismissed);
      const judged = [
        ...report.postings.listed.map((postingId): [string, string] => [postingId, '']),
        ...dismissed,
      ];
      // One statement may not update a row twice, so a posting the report names twice is written once: listed first.
      await client.query(
        `insert into postings (user_id, posting_id, verdict, reason)
         select distinct on (posting_id) $1::uuid, posting_id, verdict, reason
         from unnest($2::text[], $3::text[], $4::text[]) with ordinality as judged (posting_id, verdict, reason, position)
         order by posting_id, position
         on conflict (user_id, posting_id) do update set verdict = excluded.verdict, reason = excluded.reason, judged_at = now()`,
        [
          userId,
          judged.map(([postingId]) => postingId),
          [...report.postings.listed.map(() => LISTED), ...dismissed.map(() => DISMISSED)],
          judged.map(([, reason]) => reason),
        ],
      );
      await client.query(
        `insert into reported_roles (user_id, company, title_words, levels, reported_on)
         select run.user_id, role.company, role.title_words, role.levels, run.day from runs run, jsonb_to_recordset($2::jsonb) as role (company text, title_words text, levels text)
         where run.id = $1
         on conflict (user_id, company, title_words, levels, reported_on) do nothing`,
        [
          runId,
          JSON.stringify(
            report.reportedRoles.map(({ company, tokens, levels }) => ({
              company,
              title_words: tokens.join(' '),
              levels: levels.join(' '),
            })),
          ),
        ],
      );
    }
    if (result.exchangeRates !== undefined) {
      await client.query(
        'insert into settings (user_id, key, value) values ($1, $2, $3::jsonb) on conflict (user_id, key) do update set value = excluded.value',
        [userId, EXCHANGE_RATES_KEY, JSON.stringify(result.exchangeRates)],
      );
    }
    return 'stored';
  });
