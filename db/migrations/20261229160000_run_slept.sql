-- migrate:up

alter table runs add column slept boolean not null default false;

-- migrate:down

alter table runs drop column if exists slept;
