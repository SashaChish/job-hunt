-- When a posting was last judged, so that a crawl is sent only the memory of the last CRAWL_MEMORY_DAYS days.
-- Rows are filtered on read, never deleted. Existing rows get the time of this migration.

-- migrate:up

alter table postings add column judged_at timestamptz not null default now();

create index postings_by_user_and_judged_at on postings (user_id, judged_at);

-- migrate:down

drop index if exists postings_by_user_and_judged_at;
alter table postings drop column if exists judged_at;
