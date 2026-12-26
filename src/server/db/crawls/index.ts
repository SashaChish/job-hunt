import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { CRAWL_MEMORY_DAYS } from '@/core/constants/crawl';
import {
  crawlStartResponseSchema,
  type CrawlResultRequest,
  type CrawlStartRequest,
  type CrawlStartResponse,
} from '@/core/schemas/crawlSchema';
import { inTransaction } from '@/server/db/database';
import { RULES_CHANGED_KEY } from '@/server/db/settings';

/** The settings row that keeps the exchange rates the script fetched last. It is not a rule. */
const EXCHANGE_RATES_KEY = 'exchange_rates';
/** The settings rows a crawl is not sent as rules. */
const NOT_RULE_KEYS: readonly string[] = [EXCHANGE_RATES_KEY, RULES_CHANGED_KEY];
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
/** The record of a run as the claim and the report check it. */
const leasedRunRowSchema = z.object({ outcome: z.string(), lease: z.string().nullable() });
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

export type CrawlStart =
  | { readonly kind: 'started'; readonly crawl: CrawlStartResponse }
  | { readonly kind: 'unknown' }
  | { readonly kind: 'not leased' }
  | { readonly kind: 'claimed' };

/** Why a request about a run is refused: no such run, a lease that is not the run's, or a run that is not waiting for it. */
type Refusal = { readonly kind: 'unknown' } | { readonly kind: 'not leased' };

/** Reads the record of a run under a lock, and refuses a request whose lease is not the one the dashboard gave the run. */
const leasedRun = async (
  client: PoolClient,
  userId: string,
  runId: number,
  lease: string,
): Promise<{ outcome: string } | Refusal> => {
  const stored = z
    .array(leasedRunRowSchema)
    .parse(
      (
        await client.query(
          'select outcome, lease from runs where id = $1 and user_id = $2 for update',
          [runId, userId],
        )
      ).rows,
    )[0];
  if (stored === undefined) return { kind: 'unknown' };
  if (stored.lease === null || stored.lease !== lease) return { kind: 'not leased' };
  return { outcome: stored.outcome };
};

/**
 * Claims the run the dashboard opened for the script, with the lease it gave it, and says what the script needs: the
 * rules, the postings judged and the roles reported in the last CRAWL_MEMORY_DAYS days, and the last exchange rates.
 * A posting dismissed before the search rules last changed is sent as rejudged, not as dismissed, so the run judges it
 * again. The run notes when it read the rules: the postings it judges are stamped with that time.
 */
export const startCrawl = async (
  pool: Pool,
  userId: string,
  { runId, lease, pid, day }: CrawlStartRequest,
  now: Date,
): Promise<CrawlStart> =>
  inTransaction(pool, async (client) => {
    const run = await leasedRun(client, userId, runId, lease);
    if ('kind' in run) return run;
    if (run.outcome !== 'starting') return { kind: 'claimed' };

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
            now,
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
    await client.query(
      "update runs set outcome = 'running', pid = $3, day = $4::date, is_first_run = $5, rules_read_at = now() where id = $1 and user_id = $2",
      [runId, userId, pid, day, isFirstRun],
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
        runId,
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

export type CrawlFinish = 'stored' | 'unknown' | 'not leased' | 'closed';

/**
 * Stores how a run ended, and what it found, in one transaction. A run that is unknown, whose lease is another, or that
 * was closed already, is left as it is. The postings it judged are stamped with the time it read the rules, so a rule
 * saved while it ran judges them again on the next run.
 */
export const finishCrawl = async (
  pool: Pool,
  userId: string,
  result: CrawlResultRequest,
  now: Date,
): Promise<CrawlFinish> =>
  inTransaction(pool, async (client) => {
    const { runId } = result;
    const run = await leasedRun(client, userId, runId, result.lease);
    if ('kind' in run) return run.kind;
    if (run.outcome !== 'running') return 'closed';

    const report = result.outcome === 'ok' ? result.report : undefined;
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
        `insert into postings (user_id, posting_id, verdict, reason, judged_at)
         select distinct on (posting_id) $1::uuid, posting_id, verdict, reason,
           (select coalesce(rules_read_at, now()) from runs where id = $5)
         from unnest($2::text[], $3::text[], $4::text[]) with ordinality as judged (posting_id, verdict, reason, position)
         order by posting_id, position
         on conflict (user_id, posting_id) do update set verdict = excluded.verdict, reason = excluded.reason, judged_at = excluded.judged_at`,
        [
          userId,
          judged.map(([postingId]) => postingId),
          [...report.postings.listed.map(() => LISTED), ...dismissed.map(() => DISMISSED)],
          judged.map(([, reason]) => reason),
          runId,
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
