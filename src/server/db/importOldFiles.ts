import type { Pool } from 'pg';
import { z } from 'zod';
import { STATUSES } from '@/core/constants/applicationStatuses';
import { momentOf } from '@/core/domain/scheduleRule';
import { daySchema, type Day } from '@/core/schemas/daySchema';
import { runRecordSchema, type RunRecord } from '@/core/schemas/runSchema';
import { describeProblem } from '@/core/utils/errors';
import { inTransaction, type Queryable } from './database';
import type { DayFile, OldFiles } from './oldFiles';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const LISTED = 'listed';
const DISMISSED = 'dismissed';

const configSchema = z.record(z.string(), z.unknown());
const storedApplicationSchema = z.object({
  status: z.enum(STATUSES),
  note: z.string(),
  since: z.string().optional(),
  updated: z.string(),
});
const seenSchema = z.object({
  postings: z.array(z.string()).default([]),
  identities: z
    .array(
      z.object({
        company: z.string(),
        tokens: z.array(z.string()),
        levels: z.array(z.string()),
        date: z.string().regex(DATE_PATTERN),
      }),
    )
    .default([]),
  dismissed: z.record(z.string(), z.string()).default({}),
});

export interface Imported {
  readonly days: number;
  /** The records of runs.json. */
  readonly runs: number;
  readonly matches: number;
  readonly rejected: number;
  readonly postings: number;
  readonly reportedRoles: number;
  readonly applications: number;
  readonly settings: number;
}

export type ImportResult =
  { readonly kind: 'imported'; readonly counted: Imported } | { readonly kind: 'refused' };

/** One day report with the moments of its runs: the first start and the last end, as far as runs.json knows them. */
interface ImportedDay {
  readonly date: string;
  readonly report: Day;
  readonly startedAt: Date;
  readonly endedAt: Date;
}

const serverTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

const holdsRows = async (db: Queryable, userId: string): Promise<boolean> => {
  for (const table of [
    'runs',
    'applications',
    'settings',
    'postings',
    'reported_roles',
    'schedules',
  ]) {
    const { rows } = await db.query(
      `select exists(select 1 from ${table} where user_id = $1) as held`,
      [userId],
    );
    if (z.object({ held: z.boolean() }).parse(rows[0]).held) return true;
  }
  return false;
};

/** The day files with the times of their runs: the first start and the last end that runs.json knows, or else the hour the report was last updated. */
const importedDays = (days: readonly DayFile[], records: readonly RunRecord[]): ImportedDay[] => {
  const zone = serverTimeZone();
  return days.map(({ date, report }) => {
    const parsed = daySchema.safeParse(report);
    if (!parsed.success)
      throw new Error(
        `${date}.json is not in the expected shape (${describeProblem(parsed.error)})`,
      );
    if (parsed.data.date !== date)
      throw new Error(`${date}.json holds the report of ${parsed.data.date}.`);
    const ofThisDay = records.filter(({ started_at }) => started_at.slice(0, 10) === date);
    const starts = ofThisDay.map(({ started_at }) => started_at).toSorted();
    const ends = ofThisDay
      .map(({ ended_at }) => ended_at)
      .filter((ended) => ended !== '')
      .toSorted();
    const lastWrite = momentOf(
      date,
      CLOCK_PATTERN.test(parsed.data.updated) ? parsed.data.updated : '00:00',
      zone,
    );
    return {
      date,
      report: parsed.data,
      startedAt: starts.length === 0 ? lastWrite : new Date(starts[0] ?? date),
      endedAt:
        ends.length === 0 ? lastWrite : new Date(ends[ends.length - 1] ?? lastWrite.toISOString()),
    };
  });
};

/** Writes the old files into the database of one person, in one transaction. It refuses when the tables hold rows. */
export const importOldFiles = async (
  pool: Pool,
  userId: string,
  files: OldFiles,
): Promise<ImportResult> =>
  inTransaction(pool, async (client) => {
    if (await holdsRows(client, userId)) return { kind: 'refused' };

    const applications = z
      .record(z.string(), storedApplicationSchema)
      .parse(files.applications ?? {});
    const config = configSchema.parse(files.config ?? {});
    const records = z.array(runRecordSchema).parse(files.runs ?? []);
    const seen = seenSchema.parse(files.seen ?? {});
    const days = importedDays(files.days, records);

    await client.query(
      'insert into settings (user_id, key, value) select $1, key, value from jsonb_each($2::jsonb)',
      [userId, JSON.stringify(config)],
    );
    await client.query(
      `insert into applications (user_id, role_key, status, note, since, updated)
       select $1, role_key, status, note, since, updated
       from jsonb_to_recordset($2::jsonb) as application (role_key text, status text, note text, since timestamptz, updated timestamptz)`,
      [
        userId,
        JSON.stringify(
          Object.entries(applications).map(([role_key, application]) => ({
            role_key,
            ...application,
          })),
        ),
      ],
    );
    await client.query(
      `insert into runs (user_id, day, started_at, ended_at, pid, outcome, detail, kind)
       select $1, left(started_at, 10)::date, started_at::timestamptz, nullif(ended_at, '')::timestamptz, pid, outcome, detail, 'import'
       from jsonb_to_recordset($2::jsonb) as record (started_at text, ended_at text, pid integer, outcome text, detail text)`,
      [userId, JSON.stringify(records)],
    );

    let matches = 0;
    let rejected = 0;
    for (const { report, startedAt, endedAt } of days) {
      const { rows } = await client.query(
        `insert into runs (user_id, day, started_at, ended_at, outcome, detail, kind, is_first_run, checked, other_titles)
         values ($1, $2::date, $3, $4, 'ok', $5, 'import', $6, $7, $8) returning id::int as id`,
        [
          userId,
          report.date,
          startedAt,
          endedAt,
          `imported from search-result/${report.date}.json`,
          report.first_run,
          report.checked,
          report.other_titles,
        ],
      );
      const runId = z.object({ id: z.number().int() }).parse(rows[0]).id;
      await client.query(
        `insert into run_boards (run_id, name, listings, fresh, notes)
         select $1, name, listings, fresh, notes from jsonb_to_recordset($2::jsonb) as board (name text, listings integer, fresh integer, notes jsonb)`,
        [runId, JSON.stringify(report.boards)],
      );
      await client.query(
        `insert into run_unread (run_id, board, reason)
         select $1, board, reason from jsonb_to_recordset($2::jsonb) as unread (board text, reason text)`,
        [
          runId,
          JSON.stringify(
            report.unread.map((line) => {
              const separator = line.indexOf(': ');
              return { board: line.slice(0, separator), reason: line.slice(separator + 2) };
            }),
          ),
        ],
      );
      await client.query(
        'insert into matches (run_id, position, entry) select $1, ordinality - 1, value from jsonb_array_elements($2::jsonb) with ordinality',
        [runId, JSON.stringify(report.matches)],
      );
      await client.query(
        'insert into rejections (run_id, position, entry) select $1, ordinality - 1, value from jsonb_array_elements($2::jsonb) with ordinality',
        [runId, JSON.stringify(report.rejected)],
      );
      matches += report.matches.length;
      rejected += report.rejected.length;
    }

    const dismissed = Object.entries(seen.dismissed);
    await client.query(
      `insert into postings (user_id, posting_id, verdict, reason)
       select $1, posting_id, verdict, reason from unnest($2::text[], $3::text[], $4::text[]) as judged (posting_id, verdict, reason)
       on conflict (user_id, posting_id) do update set verdict = excluded.verdict, reason = excluded.reason`,
      [
        userId,
        [...seen.postings, ...dismissed.map(([postingId]) => postingId)],
        [...seen.postings.map(() => LISTED), ...dismissed.map(() => DISMISSED)],
        [...seen.postings.map(() => ''), ...dismissed.map(([, reason]) => reason)],
      ],
    );
    await client.query(
      `insert into reported_roles (user_id, company, title_words, levels, reported_on)
       select $1, company, title_words, levels, reported_on
       from jsonb_to_recordset($2::jsonb) as role (company text, title_words text, levels text, reported_on date)
       on conflict (user_id, company, title_words, levels, reported_on) do nothing`,
      [
        userId,
        JSON.stringify(
          seen.identities.map(({ company, tokens, levels, date }) => ({
            company,
            title_words: tokens.join(' '),
            levels: levels.join(' '),
            reported_on: date,
          })),
        ),
      ],
    );

    return {
      kind: 'imported',
      counted: {
        days: days.length,
        runs: records.length,
        matches,
        rejected,
        postings: seen.postings.length + dismissed.length,
        reportedRoles: seen.identities.length,
        applications: Object.keys(applications).length,
        settings: Object.keys(config).length,
      },
    };
  });
