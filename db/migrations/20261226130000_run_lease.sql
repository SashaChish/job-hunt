-- The dashboard opens the record of a run before it starts the script, with a lease: a random word that it hands the
-- script along with the run id. The record is "starting" until the script claims it with that lease, and "running"
-- from then on, so a script that reaches another dashboard is refused there. One open record per person, kept by an
-- index. rules_read_at is when the run read the rules, the time its judged postings are stamped with.

-- migrate:up

alter table runs drop constraint runs_outcome_check;
alter table runs add constraint runs_outcome_check
    check (outcome in ('starting', 'running', 'ok', 'failed', 'interrupted'));
alter table runs add column lease text;
alter table runs add column rules_read_at timestamptz;

-- Of the records still open, only the newest can belong to a process that is alive.
update runs r set outcome = 'interrupted', detail = 'the process was killed or the Mac was restarted',
        ended_at = coalesce(r.ended_at, now())
    where r.outcome = 'running'
        and r.id <> (select max(o.id) from runs o where o.user_id = r.user_id and o.outcome = 'running');

create unique index runs_one_open_per_user on runs (user_id) where outcome in ('starting', 'running');

-- migrate:down

drop index if exists runs_one_open_per_user;
update runs set outcome = 'interrupted', ended_at = coalesce(ended_at, now()) where outcome = 'starting';
alter table runs drop column if exists rules_read_at;
alter table runs drop column if exists lease;
alter table runs drop constraint runs_outcome_check;
alter table runs add constraint runs_outcome_check check (outcome in ('running', 'ok', 'failed', 'interrupted'));
