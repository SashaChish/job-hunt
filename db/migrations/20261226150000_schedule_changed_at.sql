-- migrate:up

alter table schedules add column changed_at timestamptz;

-- migrate:down

alter table schedules drop column if exists changed_at;
