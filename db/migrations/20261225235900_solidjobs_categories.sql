-- migrate:up

update settings
set value = (value - 'category') || jsonb_build_object('categories', jsonb_build_array(value -> 'category'))
where key = 'solidjobs' and jsonb_typeof(value -> 'category') = 'string';

-- migrate:down

update settings
set value = (value - 'categories') || jsonb_build_object('category', value -> 'categories' ->> 0)
where key = 'solidjobs' and jsonb_typeof(value -> 'categories') = 'array';
