-- migrate:up

alter table postings add column judged_at timestamptz not null default now();

create index postings_by_user_and_judged_at on postings (user_id, judged_at);

-- migrate:down

drop index if exists postings_by_user_and_judged_at;
alter table postings drop column if exists judged_at;
