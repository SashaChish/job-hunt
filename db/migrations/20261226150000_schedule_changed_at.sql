-- When the owner last switched the daily crawl on or moved its time. A time of the day counts only when it comes after
-- that change, so a schedule switched on or moved to a time already past today waits for the next day, while a crawl
-- the dashboard missed by being off still starts when it is back.

-- migrate:up

alter table schedules add column changed_at timestamptz;

-- migrate:down

alter table schedules drop column if exists changed_at;
