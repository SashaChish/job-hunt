-- The key of a role on each match, so that a page or an endpoint finds a role without folding every day.
-- role_key_of() mirrors roleKey() in src/core/domain/roleKey: company|title words|levels, each list joined by a
-- space in the order it is stored. src/server/db/applications/applications.test.ts checks that the two give the same key.

-- migrate:up

-- The words of a JSON list joined by a space, in the order of the list; '' for an empty list or for anything else.
create function joined_words(words jsonb) returns text
    language sql immutable parallel safe
    return (
        select coalesce(string_agg(word, ' ' order by position), '')
        from jsonb_array_elements_text(case when jsonb_typeof(words) = 'array' then words else '[]'::jsonb end)
            with ordinality as listed(word, position)
    );

-- Null for an identity that is not a JSON object.
create function role_key_of(identity jsonb) returns text
    language sql immutable parallel safe
    return case when jsonb_typeof(identity) = 'object' then
        coalesce(identity ->> 'company', '') || '|' || joined_words(identity -> 'tokens') || '|'
            || joined_words(identity -> 'levels')
    end;

alter table matches add column role_key text generated always as (role_key_of(entry -> 'identity')) stored;

create index matches_by_role_key on matches (role_key);

-- The days of the runs that ended well, newest or oldest first, for the neighbours of a day.
create index runs_by_user_outcome_and_day on runs (user_id, outcome, day);

-- migrate:down

drop index if exists runs_by_user_outcome_and_day;
alter table matches drop column if exists role_key;
drop function if exists role_key_of(jsonb);
drop function if exists joined_words(jsonb);
