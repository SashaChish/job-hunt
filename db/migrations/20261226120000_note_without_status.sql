-- migrate:up

alter table applications alter column status drop not null;
alter table applications add constraint applications_status_or_note check (status is not null or note <> '');

-- migrate:down

delete from applications where status is null;
alter table applications drop constraint if exists applications_status_or_note;
alter table applications alter column status set not null;
