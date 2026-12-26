-- solid.jobs takes several kinds of role. The one category a row held becomes a list of one; the other keys of the
-- row, such as a page limit a check set, stay.

-- migrate:up

update settings
set value = (value - 'category') || jsonb_build_object('categories', jsonb_build_array(value -> 'category'))
where key = 'solidjobs' and jsonb_typeof(value -> 'category') = 'string';

-- migrate:down

-- A row that holds several categories keeps the first.
update settings
set value = (value - 'categories') || jsonb_build_object('category', value -> 'categories' ->> 0)
where key = 'solidjobs' and jsonb_typeof(value -> 'categories') = 'array';
