-- migrate:up

create function joined_words(words jsonb) returns text
    language sql immutable parallel safe
    return (
        select coalesce(string_agg(word, ' ' order by position), '')
        from jsonb_array_elements_text(case when jsonb_typeof(words) = 'array' then words else '[]'::jsonb end)
            with ordinality as listed(word, position)
    );

create function role_key_of(identity jsonb) returns text
    language sql immutable parallel safe
    return case when jsonb_typeof(identity) = 'object' then
        coalesce(identity ->> 'company', '') || '|' || joined_words(identity -> 'tokens') || '|'
            || joined_words(identity -> 'levels')
    end;

alter table matches add column role_key text generated always as (role_key_of(entry -> 'identity')) stored;

create index matches_by_role_key on matches (role_key);

create index runs_by_user_outcome_and_day on runs (user_id, outcome, day);

-- migrate:down

drop index if exists runs_by_user_outcome_and_day;
alter table matches drop column if exists role_key;
drop function if exists role_key_of(jsonb);
drop function if exists joined_words(jsonb);
