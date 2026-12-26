-- migrate:up

create statistics rejections_search_text on ((entry ->> 'title') || ' ' || (entry ->> 'company')) from rejections;

analyze rejections;

-- migrate:down

drop statistics if exists rejections_search_text;
