-- migrate:up

create table career_companies (
    user_id uuid not null references users(id) on delete cascade,
    board text not null check (board in ('greenhouse', 'lever', 'ashby')),
    token text not null check (token = lower(token) and token <> ''),
    name text not null check (name <> ''),
    state text not null check (state in ('proposed', 'followed', 'hidden')),
    found_via text,
    found_at timestamptz not null default now(),
    checked_at timestamptz,
    open_roles integer,
    fitting_roles integer,
    gone_at timestamptz,
    primary key (user_id, board, token)
);

create table career_probes (
    user_id uuid not null references users(id) on delete cascade,
    company text not null,
    probed_at timestamptz not null,
    primary key (user_id, company)
);

insert into career_companies (user_id, board, token, name, state)
select stored.user_id, stored.key, lower(company.key), company.value, 'followed'
from settings stored, jsonb_each_text(stored.value -> 'companies') as company
where stored.key in ('greenhouse', 'lever', 'ashby')
  and jsonb_typeof(stored.value -> 'companies') = 'object'
  and trim(company.key) <> ''
  and trim(company.value) <> ''
on conflict do nothing;

update settings
set value = value - 'companies'
where key in ('greenhouse', 'lever', 'ashby')
  and jsonb_typeof(value) = 'object';

delete from settings
where key in ('greenhouse', 'lever', 'ashby')
  and value = '{}'::jsonb;

-- migrate:down

insert into settings (user_id, key, value)
select owner.id, board.key, jsonb_build_object('companies', coalesce(
    (select jsonb_object_agg(company.token, company.name)
     from career_companies company
     where company.user_id = owner.id and company.board = board.key and company.state = 'followed'),
    '{}'::jsonb))
from users owner, unnest(array['greenhouse', 'lever', 'ashby']) as board (key)
on conflict (user_id, key) do update set value = settings.value || excluded.value;

drop table career_probes;
drop table career_companies;
