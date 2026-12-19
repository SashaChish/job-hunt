-- The search of filtered-out roles (searchRejections in src/server/db/days.ts) filters on the title and the company
-- joined by a space. Without statistics on that text the planner guesses that a word keeps 0.5% of the rows, and for
-- a common word it scans every filtered-out role once for each run: about a second for a year of runs.

-- migrate:up

create statistics rejections_search_text on ((entry ->> 'title') || ' ' || (entry ->> 'company')) from rejections;

analyze rejections;

-- migrate:down

drop statistics if exists rejections_search_text;
