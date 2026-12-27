-- migrate:up

-- What these boards are asked for comes from the Role section, so nothing reads the words the owner typed for them.
update settings
set value = value - 'categories' - 'keywords'
where key in ('nofluffjobs', 'justjoin', 'solidjobs', 'pracuj', 'theprotocol', 'luxoft')
  and jsonb_typeof(value) = 'object';

delete from settings
where key in ('nofluffjobs', 'justjoin', 'solidjobs', 'pracuj', 'theprotocol', 'luxoft')
  and value = '{}'::jsonb;

-- migrate:down

-- The words are gone and cannot be made again: the page of that version sets them afresh.
select 1;
