-- Everything the dashboard must keep. Each table that belongs to one person is keyed by user_id,
-- so that accounts can come later without a change of the schema.

-- migrate:up

-- One row, the owner, until accounts exist.
create table users (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now()
);

-- Every key of settings/config.json, and the cached exchange rates.
create table settings (
    user_id uuid not null references users(id) on delete cascade,
    key text not null,
    value jsonb not null,
    primary key (user_id, key)
);

-- Whether the daily crawl is on, at what local time, and when a scheduled start last fired.
create table schedules (
    user_id uuid not null primary key references users(id) on delete cascade,
    is_enabled boolean not null default false,
    run_at time not null,
    time_zone text not null,
    last_started_at timestamptz
);

-- One crawl, or one day file brought in by the import. A record is open while ended_at is null.
create table runs (
    id bigint generated always as identity primary key,
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    started_at timestamptz not null,
    ended_at timestamptz,
    pid integer,
    outcome text not null check (outcome in ('running', 'ok', 'failed', 'interrupted')),
    detail text not null default '',
    kind text not null default 'crawl' check (kind in ('crawl', 'import')),
    is_first_run boolean not null default false,
    checked integer not null default 0,
    other_titles integer not null default 0
);

create index runs_by_user_and_day on runs (user_id, day, started_at);
create index runs_by_user_and_start on runs (user_id, started_at desc);

-- What each board gave in one run.
create table run_boards (
    run_id bigint not null references runs(id) on delete cascade,
    name text not null,
    listings integer not null,
    fresh integer not null default 0,
    notes jsonb not null default '[]',
    primary key (run_id, name)
);

-- A board that could not be read in one run, and why.
create table run_unread (
    run_id bigint not null references runs(id) on delete cascade,
    board text not null,
    reason text not null,
    primary key (run_id, board)
);

-- A role that matched in one run: the entry of the day report, in the order of the report.
create table matches (
    id bigint generated always as identity primary key,
    run_id bigint not null references runs(id) on delete cascade,
    position integer not null,
    entry jsonb not null
);

create index matches_by_run on matches (run_id, position);

-- A role filtered out in one run, with its reason.
create table rejections (
    id bigint generated always as identity primary key,
    run_id bigint not null references runs(id) on delete cascade,
    position integer not null,
    entry jsonb not null
);

create index rejections_by_run on rejections (run_id, position);

-- The memory of the postings already judged.
create table postings (
    id bigint generated always as identity primary key,
    user_id uuid not null references users(id) on delete cascade,
    posting_id text not null,
    verdict text not null,
    reason text not null default '',
    unique (user_id, posting_id)
);

-- A role that was reported on a day, so that it is not reported again. The dashboard keys a role by its
-- company and its title words and levels, each a sorted list of single words: here they are text, joined by a space.
create table reported_roles (
    id bigint generated always as identity primary key,
    user_id uuid not null references users(id) on delete cascade,
    company text not null,
    title_words text not null,
    levels text not null,
    reported_on date not null,
    unique (user_id, company, title_words, levels, reported_on)
);

create index reported_roles_by_user_and_day on reported_roles (user_id, reported_on);

-- The status of a role. since is null on entries written before statuses were dated.
create table applications (
    user_id uuid not null references users(id) on delete cascade,
    role_key text not null,
    status text not null,
    note text not null default '',
    since timestamptz,
    updated timestamptz not null,
    primary key (user_id, role_key)
);

insert into users (id) values ('0b504bcd-45a2-4101-bcbe-4764892f7f6c');

-- migrate:down

drop table if exists applications cascade;
drop table if exists reported_roles cascade;
drop table if exists postings cascade;
drop table if exists rejections cascade;
drop table if exists matches cascade;
drop table if exists run_unread cascade;
drop table if exists run_boards cascade;
drop table if exists runs cascade;
drop table if exists schedules cascade;
drop table if exists settings cascade;
drop table if exists users cascade;
