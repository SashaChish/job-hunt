import { z } from 'zod';
import { CAREER_BOARD_KEYS, type CareerBoardKey } from '@/core/constants/boards';
import {
  CAREER_PROBE_DAYS,
  CAREER_PROBES_PER_RUN,
  CAREER_RECHECK_DAYS,
  CAREER_RECHECKS_PER_RUN,
  CRAWL_MEMORY_DAYS,
} from '@/core/constants/crawl';
import { CAREER_BOARDS } from '@/core/schemas/boards';
import {
  careerBoardKeySchema,
  careerCompanySchema,
  type CareerCompany,
  type CareerCompanyAddition,
  type CareerCompanyStateChange,
} from '@/core/schemas/careerCompanies';
import type { CareerPages, CareerPool } from '@/core/schemas/crawlSchema';
import type { Queryable } from '@/server/db/database';

const COLUMNS =
  'board, token, name, state, found_via, found_at, checked_at, open_roles, fitting_roles, gone_at';

const companyRowSchema = z.object({
  board: z.string(),
  token: z.string(),
  name: z.string(),
  state: z.string(),
  found_via: z.string().nullable(),
  found_at: z.date(),
  checked_at: z.date().nullable(),
  open_roles: z.number().nullable(),
  fitting_roles: z.number().nullable(),
  gone_at: z.date().nullable(),
});

type CompanyRow = z.infer<typeof companyRowSchema>;

const toCareerCompany = (row: CompanyRow): CareerCompany =>
  careerCompanySchema.parse({
    board: row.board,
    token: row.token,
    name: row.name,
    state: row.state,
    foundVia: row.found_via,
    foundAt: row.found_at.toISOString(),
    checkedAt: row.checked_at?.toISOString() ?? null,
    openRoles: row.open_roles,
    fittingRoles: row.fitting_roles,
    goneAt: row.gone_at?.toISOString() ?? null,
  });

const toCareerCompanies = (rows: unknown): CareerCompany[] =>
  z.array(companyRowSchema).parse(rows).map(toCareerCompany);

export const readCareerCompanies = async (
  db: Queryable,
  userId: string,
): Promise<CareerCompany[]> => {
  const { rows } = await db.query(
    `select ${COLUMNS} from career_companies where user_id = $1 order by board, lower(name), token`,
    [userId],
  );
  return toCareerCompanies(rows);
};

export const setCareerCompanyState = async (
  db: Queryable,
  userId: string,
  { board, token, state }: CareerCompanyStateChange,
): Promise<CareerCompany | 'unknown'> => {
  const { rows } = await db.query(
    `update career_companies set state = $4 where user_id = $1 and board = $2 and token = $3 returning ${COLUMNS}`,
    [userId, board, token, state],
  );
  return toCareerCompanies(rows)[0] ?? 'unknown';
};

export const addCareerCompany = async (
  db: Queryable,
  userId: string,
  { board, token, name }: CareerCompanyAddition,
  now: Date,
): Promise<CareerCompany> => {
  const { rows } = await db.query(
    `insert into career_companies (user_id, board, token, name, state, found_at) values ($1, $2, $3, $4, 'followed', $5)
     on conflict (user_id, board, token) do update set name = excluded.name, state = 'followed'
     returning ${COLUMNS}`,
    [userId, board, token, name, now],
  );
  const [added] = toCareerCompanies(rows);
  if (added === undefined) throw new Error(`The company ${board}/${token} was not stored.`);
  return added;
};

const followedRowSchema = z.object({
  board: careerBoardKeySchema,
  token: z.string(),
  name: z.string(),
});

export const readFollowedCompanies = async (
  db: Queryable,
  userId: string,
): Promise<Partial<Record<CareerBoardKey, Record<string, string>>>> => {
  const { rows } = await db.query(
    "select board, token, name from career_companies where user_id = $1 and state = 'followed' order by board, token",
    [userId],
  );
  const followed = z.array(followedRowSchema).parse(rows);
  return Object.fromEntries(
    CAREER_BOARD_KEYS.map((key) => [
      key,
      Object.fromEntries(
        followed.filter(({ board }) => board === key).map(({ token, name }) => [token, name]),
      ),
    ]),
  );
};

const CAREER_BOARD_NAMES = CAREER_BOARDS.map(({ name }) => name);

const CANDIDATES_SQL = `with seen as (
    select seen_role.entry ->> 'company' as company, seen_role.entry ->> 'source' as source, run.started_at
    from matches seen_role join runs run on run.id = seen_role.run_id
    where run.user_id = $1 and run.outcome = 'ok' and run.started_at > $2::timestamptz - make_interval(days => $3::int)
    union all
    select seen_role.entry ->> 'company', seen_role.entry ->> 'source', run.started_at
    from rejections seen_role join runs run on run.id = seen_role.run_id
    where run.user_id = $1 and run.outcome = 'ok' and run.started_at > $2::timestamptz - make_interval(days => $3::int)
      and seen_role.entry ->> 'stage' is distinct from 'title'
  )
  select (array_agg(company order by started_at desc))[1] as company,
         (array_agg(source order by started_at desc))[1] as seen_on
  from seen
  where trim(coalesce(company, '')) <> '' and not (coalesce(source, '') = any($4::text[]))
    and not exists (
      select 1 from career_probes probe
      where probe.user_id = $1 and probe.company = lower(seen.company)
        and probe.probed_at > $2::timestamptz - make_interval(days => $5::int)
    )
  group by lower(company)
  order by max(started_at) desc, lower(company)
  limit $6`;

const RECHECK_SQL = `select board, token from career_companies
  where user_id = $1 and state <> 'hidden'
    and (checked_at is null or checked_at < $2::timestamptz - make_interval(days => $3::int))
  order by checked_at asc nulls first, found_at, board, token
  limit $4`;

const candidateRowSchema = z.object({ company: z.string(), seen_on: z.string().nullable() });
const recheckRowSchema = z.object({ board: careerBoardKeySchema, token: z.string() });

export const readCareerPool = async (
  db: Queryable,
  userId: string,
  now: Date,
): Promise<CareerPool> => {
  const candidates = z
    .array(candidateRowSchema)
    .parse(
      (
        await db.query(CANDIDATES_SQL, [
          userId,
          now,
          CRAWL_MEMORY_DAYS,
          CAREER_BOARD_NAMES,
          CAREER_PROBE_DAYS,
          CAREER_PROBES_PER_RUN,
        ])
      ).rows,
    );
  const recheck = z
    .array(recheckRowSchema)
    .parse(
      (await db.query(RECHECK_SQL, [userId, now, CAREER_RECHECK_DAYS, CAREER_RECHECKS_PER_RUN]))
        .rows,
    );
  return {
    candidates: candidates.map(({ company, seen_on }) => ({ company, seenOn: seen_on ?? '' })),
    recheck,
  };
};

export const storeCareerPages = async (
  db: Queryable,
  userId: string,
  { probed, found, checked }: CareerPages,
  now: Date,
): Promise<void> => {
  await db.query(
    `insert into career_probes (user_id, company, probed_at)
     select distinct $1::uuid, lower(company), $2::timestamptz from unnest($3::text[]) as probed (company)
     where trim(company) <> ''
     on conflict (user_id, company) do update set probed_at = excluded.probed_at`,
    [userId, now, probed],
  );
  await db.query(
    `insert into career_companies (user_id, board, token, name, state, found_via, found_at, checked_at, open_roles, fitting_roles)
     select distinct on (board, lower(token)) $1::uuid, board, lower(token), company, 'proposed', nullif("seenOn", ''), $2::timestamptz, $2::timestamptz, "openRoles", "fittingRoles"
     from jsonb_to_recordset($3::jsonb) as page (board text, token text, company text, "seenOn" text, "openRoles" integer, "fittingRoles" integer)
     order by board, lower(token)
     on conflict (user_id, board, token) do update
       set checked_at = excluded.checked_at, open_roles = excluded.open_roles, fitting_roles = excluded.fitting_roles, gone_at = null`,
    [userId, now, JSON.stringify(found)],
  );
  await db.query(
    `update career_companies company
     set checked_at = $2::timestamptz, open_roles = page."openRoles", fitting_roles = page."fittingRoles",
         gone_at = case when page."isGone" then coalesce(company.gone_at, $2::timestamptz) end
     from jsonb_to_recordset($3::jsonb) as page (board text, token text, "openRoles" integer, "fittingRoles" integer, "isGone" boolean)
     where company.user_id = $1 and company.board = page.board and company.token = lower(page.token)`,
    [userId, now, JSON.stringify(checked)],
  );
};
