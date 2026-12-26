-- The identity of a role now keeps the short words of a title that say what the role is (SHORT_TITLE_WORDS in
-- script/vocab.py), reads CSharp as C#, and leaves "S.A." and the spelled-out Polish legal forms out of a company
-- (role_identity and company_key in script/matching.py). The identities stored are rewritten by the same rules, and so
-- are the keys of the statuses: a status whose role now splits into several goes with each of them, and of statuses
-- whose roles now merge, the one changed last stays. The rewrite gives the same result when it runs again.
-- reported_roles keeps no title, so a role reported before keeps its words: same_role still finds it, as its words
-- are a part of the new ones.

-- migrate:up

-- company_key: a legal ending is taken off, again and again, unless nothing would be left.
create function migration_company_key(company text) returns text
    language plpgsql immutable
as $$
declare
    shorter text;
begin
    loop
        shorter := btrim(regexp_replace(company,
            '(^|\s)(sp\s*z\s*o\s*o\s*k?|sp\s*k|s\s*a|spolka\s+akcyjna|spolka\s+z\s+ograniczona\s+odpowiedzialnoscia|ltd|llc|inc|limited|gmbh|co)$',
            ''));
        if shorter = '' or shorter = company then
            return company;
        end if;
        company := shorter;
    end loop;
end
$$;

-- vocab.fold: the solid letters spelled out, the accents dropped, lower case.
create function migration_fold(value text) returns text
    language sql immutable
    return lower(regexp_replace(normalize(
        replace(replace(replace(replace(replace(
            translate(value, 'łŁøØđĐıŧŦ', 'lLoOdDitT'),
            'ß', 'ss'), 'æ', 'ae'), 'Æ', 'AE'), 'œ', 'oe'), 'Œ', 'OE'),
        NFKD), '[^\x01-\x7f]', '', 'g'));

-- The words of a title in SHORT_TITLE_WORDS, read as role_identity reads a word.
create function migration_short_words(title text) returns text[]
    language sql immutable
    return (
        select coalesce(array_agg(distinct token), '{}')
        from (
            select regexp_replace(word[1], '[^a-z0-9+#/]', '', 'g') as token
            from regexp_matches(migration_fold(title), '[a-z0-9+#.]+', 'g') as word
        ) as words
        where token = any (array['3d', 'ai', 'ar', 'bi', 'c', 'c#', 'go', 'js', 'ml', 'qa', 'ts', 'ui', 'ux', 'vr'])
    );

-- The words of an identity, with the short words of its title, in the order identity_to_json gives.
create function migration_tokens(tokens text[], title text) returns text[]
    language sql immutable
    return (
        select coalesce(array_agg(token order by token collate "C"), '{}')
        from (
            select case when token = 'csharp' then 'c#' else token end as token from unnest(tokens) as listed(token)
            union
            select unnest(migration_short_words(coalesce(title, '')))
        ) as words
    );

create function migration_words_of(identity jsonb) returns text[]
    language sql immutable
    return array(select jsonb_array_elements_text(identity -> 'tokens'));

create temporary table moved_matches as select id, role_key as old_key from matches;

update matches
set entry = jsonb_set(
    jsonb_set(entry, '{identity,company}', to_jsonb(migration_company_key(entry #>> '{identity,company}'))),
    '{identity,tokens}',
    to_jsonb(migration_tokens(migration_words_of(entry -> 'identity'), entry ->> 'title')))
where jsonb_typeof(entry -> 'identity') = 'object'
    and jsonb_typeof(entry #> '{identity,company}') = 'string'
    and jsonb_typeof(entry #> '{identity,tokens}') = 'array';

-- A key a match had, and each key the same match has now.
create temporary table moved_keys as
    select distinct moved.old_key, matches.role_key as new_key
    from moved_matches as moved join matches using (id)
    where moved.old_key is not null and matches.role_key is not null;

-- A key no match holds is rewritten from its own words: its company and C#, as it has no title.
create function migration_key(role_key text) returns text
    language sql immutable
    return migration_company_key(split_part(role_key, '|', 1)) || '|'
        || array_to_string(migration_tokens(string_to_array(nullif(split_part(role_key, '|', 2), ''), ' '), ''), ' ')
        || '|' || split_part(role_key, '|', 3);

create temporary table moved_applications as
    select distinct on (applications.user_id, coalesce(moved.new_key, migration_key(applications.role_key)))
        applications.user_id,
        coalesce(moved.new_key, migration_key(applications.role_key)) as role_key,
        applications.status,
        applications.note,
        applications.since,
        applications.updated
    from applications left join moved_keys as moved on moved.old_key = applications.role_key
    order by applications.user_id, coalesce(moved.new_key, migration_key(applications.role_key)),
        applications.updated desc;

delete from applications;
insert into applications (user_id, role_key, status, note, since, updated)
    select user_id, role_key, status, note, since, updated from moved_applications;

-- Of two reported roles that are now one, the first stays.
delete from reported_roles as later
using reported_roles as earlier
where earlier.user_id = later.user_id
    and earlier.reported_on = later.reported_on
    and earlier.levels = later.levels
    and earlier.id < later.id
    and migration_company_key(earlier.company) = migration_company_key(later.company)
    and migration_key('|' || earlier.title_words || '|') = migration_key('|' || later.title_words || '|');

update reported_roles
set company = migration_company_key(company),
    title_words = split_part(migration_key('|' || title_words || '|'), '|', 2);

drop table moved_applications;
drop table moved_keys;
drop table moved_matches;
drop function migration_key(text);
drop function migration_words_of(jsonb);
drop function migration_tokens(text[], text);
drop function migration_short_words(text);
drop function migration_fold(text);
drop function migration_company_key(text);

-- migrate:down

-- The identities before the rewrite are not kept, so they cannot be restored; the rules of the script that made them
-- are in its history.
select 1;
