-- One row per section of the search rules, in the shape find_jobs.py reads since the rules stopped naming one role.
-- For every person, the rows of the earlier shape are converted once: the levels and the languages the owner typed in
-- the words of the boards become the ladder and the codes of script/vocab.py, and each career page gets a row of its
-- own. The address, the page limits and the pay conversion of a board are constants of the script now.
-- The conversion stores when the rules changed (rules_changed_at), so the next run judges again what was dropped before.

-- migrate:up

with old as (
  select s.user_id, jsonb_object_agg(s.key, s.value) as rules
  from settings s
  where s.user_id in (
    select user_id from settings
    where key in ('required_title_words_any', 'core_stack', 'seniorities', 'accepted_languages', 'career_pages')
  )
  group by s.user_id
),
region_words as (
  select o.user_id, w.word,
    case
      when w.word in ('poland', 'polska') then 'poland'
      when w.word in ('europe', 'european', 'emea', 'eu', 'eea') then 'europe'
      when w.word in ('worldwide', 'global', 'anywhere', 'international', 'world') then 'worldwide'
    end as region
  from old o
  cross join lateral jsonb_array_elements_text(coalesce(o.rules -> 'eligible_location_words', '[]'::jsonb)) as w(word)
),
level_words as (
  select o.user_id, w.ordinality, lower(w.word) as word,
    case lower(w.word)
      when 'trainee' then 'trainee' when 'intern' then 'trainee'
      when 'junior' then 'junior'
      when 'middle' then 'mid' when 'mid' then 'mid' when 'regular' then 'mid' when 'medium' then 'mid'
      when 'senior' then 'senior' when 'lead' then 'lead' when 'expert' then 'expert'
      when 'manager' then 'manager'
    end as level
  from old o
  cross join lateral jsonb_array_elements_text(
    coalesce(o.rules -> 'seniorities', '["Senior", "Lead", "Expert", "Middle"]'::jsonb)
  ) with ordinality as w(word, ordinality)
),
language_codes as (
  select o.user_id, w.ordinality, case lower(w.word) when 'ua' then 'uk' else lower(w.word) end as code
  from old o
  cross join lateral jsonb_array_elements_text(
    coalesce(o.rules -> 'accepted_languages', '["en", "uk", "ua", "ru"]'::jsonb)
  ) with ordinality as w(word, ordinality)
),
cities as (
  select o.user_id, c.ordinality, c.city, translate(lower(c.city), 'óąęśłżźćń', 'oaeslzzcn') as folded
  from old o
  cross join lateral jsonb_array_elements_text(coalesce(o.rules -> 'hybrid_cities', '["Kraków"]'::jsonb))
    with ordinality as c(city, ordinality)
),
excluded_titles as (
  select o.user_id, w.ordinality, w.word, translate(lower(w.word), 'óąęśłżźćń', 'oaeslzzcn') as folded
  from old o
  cross join lateral jsonb_array_elements_text(coalesce(o.rules -> 'excluded_title_words', '[]'::jsonb))
    with ordinality as w(word, ordinality)
),
converted as (
  select o.user_id, 'role' as key, jsonb_build_object(
    'titles_any', coalesce(o.rules -> 'required_title_words_any', '["frontend", "react"]'::jsonb),
    'titles_none', (
      -- Of the spellings of one word, the first the owner stored stays.
      select coalesce(jsonb_agg(x.word order by x.ordinality), '[]'::jsonb)
      from (select distinct on (t.folded) t.word, t.ordinality from excluded_titles t where t.user_id = o.user_id
            order by t.folded, t.ordinality) x
    ),
    'skills_core', coalesce(o.rules -> 'core_stack', '["React", "Next.js", "TypeScript", "JavaScript"]'::jsonb),
    'skills_other', coalesce(o.rules -> 'stacks_not_on_cv', '[]'::jsonb)
  ) as value
  from old o
  union all
  select o.user_id, 'location', jsonb_build_object(
    'remote_regions', (
      -- In the order of the ladder of regions, from the nearest.
      select coalesce(
        jsonb_agg(x.region order by array_position(array['poland', 'europe', 'worldwide'], x.region)), '[]'::jsonb
      )
      from (select distinct r.region from region_words r where r.user_id = o.user_id and r.region is not null) x
    ),
    'remote_words', (
      select coalesce(jsonb_agg(y.word), '[]'::jsonb)
      from (select distinct r.word from region_words r where r.user_id = o.user_id and r.region is null) y
    ),
    'hybrid_cities', (
      -- Of the spellings of one city, the first the owner stored stays.
      select coalesce(jsonb_agg(z.city order by z.ordinality), '[]'::jsonb)
      from (select distinct on (c.folded) c.ordinality, c.city from cities c where c.user_id = o.user_id order by c.folded, c.ordinality) z
    ),
    'onsite_cities', '[]'::jsonb
  )
  from old o
  union all
  select o.user_id, 'pay', jsonb_build_object(
    'min_monthly', coalesce(o.rules -> 'salary_min_monthly', '14000'::jsonb),
    'keep_without_pay', true
  )
  from old o
  union all
  select o.user_id, 'level', jsonb_build_object(
    'accepted', (
      select coalesce(jsonb_agg(x.level order by x.ordinality), '["mid", "senior", "lead", "expert"]'::jsonb)
      from (
        select distinct on (l.level) l.level, l.ordinality from level_words l
        where l.user_id = o.user_id and l.level is not null
        order by l.level, l.ordinality
      ) x
    ),
    'max_years_asked', coalesce(o.rules -> 'required_years_max', '6'::jsonb)
  )
  from old o
  union all
  select o.user_id, 'languages', jsonb_build_object(
    'spoken', (
      select coalesce(jsonb_agg(x.code order by x.ordinality), '["en", "uk", "ru"]'::jsonb)
      from (select distinct on (l.code) l.code, l.ordinality from language_codes l where l.user_id = o.user_id order by l.code, l.ordinality) x
    )
  )
  from old o
  union all
  select o.user_id, 'cv', jsonb_build_object('skills', coalesce(o.rules -> 'cv_skills', '[]'::jsonb)) from old o
  union all
  select o.user_id, 'freshness', jsonb_build_object('max_days', coalesce(o.rules -> 'max_posting_age_days', '0'::jsonb)) from old o
  union all
  select o.user_id, 'companies', '{"excluded": []}'::jsonb from old o
  union all
  select o.user_id, k.key, k.value
  from old o
  cross join lateral (values
    ('nofluffjobs', jsonb_build_object('categories', coalesce(o.rules -> 'nofluffjobs' -> 'categories', '["frontend"]'::jsonb))),
    ('justjoin', jsonb_build_object('categories', coalesce(o.rules -> 'justjoin' -> 'categories', '["javascript"]'::jsonb))),
    ('solidjobs', jsonb_build_object('category', coalesce(o.rules -> 'solidjobs' -> 'category', '"Developer"'::jsonb))),
    ('pracuj', jsonb_build_object('keywords', coalesce(o.rules -> 'pracuj' -> 'keywords', '["senior frontend", "frontend developer", "react developer"]'::jsonb))),
    ('theprotocol', jsonb_build_object('keywords', coalesce(o.rules -> 'theprotocol' -> 'keywords', '["frontend developer", "react developer", "frontend"]'::jsonb))),
    ('luxoft', jsonb_build_object('keywords', coalesce(o.rules -> 'luxoft' -> 'keywords', '["React", "Frontend", "Front-end"]'::jsonb))),
    ('greenhouse', jsonb_build_object('companies', coalesce(o.rules -> 'career_pages' -> 'greenhouse' -> 'companies', '{}'::jsonb))),
    ('lever', jsonb_build_object('companies', coalesce(o.rules -> 'career_pages' -> 'lever' -> 'companies', '{}'::jsonb))),
    ('ashby', jsonb_build_object('companies', coalesce(o.rules -> 'career_pages' -> 'ashby' -> 'companies', '{}'::jsonb)))
  ) as k(key, value)
  union all
  -- The conversion changed the rules: the next run judges again what was dropped before it.
  select o.user_id, 'rules_changed_at', to_jsonb(now()) from old o
)
insert into settings (user_id, key, value)
select user_id, key, value from converted
on conflict (user_id, key) do update set value = excluded.value;

delete from settings where key in (
  'required_title_words_any', 'excluded_title_words', 'core_stack', 'core_title_words', 'stacks_not_on_cv',
  'eligible_location_words', 'hybrid_cities', 'salary_min_monthly', 'mid_level_without_salary', 'seniorities',
  'senior_title_words', 'junior_title_words', 'required_years_min', 'required_years_max', 'accepted_languages',
  'other_language_names', 'other_language_title_stems', 'cv_skills', 'ignored_musts', 'skill_aliases',
  'max_posting_age_days', 'min_listings_expected', 'exchange_rates_url', 'hours_per_month_for_hourly_rates',
  'days_per_month_for_daily_rates', 'months_per_year_for_annual_rates', 'reject_ads_in_polish',
  'bulldogjob', 'onlyfrontendjobs', 'career_pages'
);

-- migrate:down

with new as (
  select s.user_id, jsonb_object_agg(s.key, s.value) as rules
  from settings s
  where s.user_id in (select user_id from settings where key = 'role')
  group by s.user_id
),
restored as (
  select n.user_id, 'required_title_words_any' as key, n.rules -> 'role' -> 'titles_any' as value from new n
  union all select n.user_id, 'excluded_title_words', n.rules -> 'role' -> 'titles_none' from new n
  union all select n.user_id, 'core_stack', n.rules -> 'role' -> 'skills_core' from new n
  union all select n.user_id, 'stacks_not_on_cv', n.rules -> 'role' -> 'skills_other' from new n
  union all select n.user_id, 'core_title_words', '["react", "next", "typescript", "javascript"]'::jsonb from new n
  union all
  select n.user_id, 'eligible_location_words', (
    select coalesce(jsonb_agg(x.word), '[]'::jsonb) from (
      select w.word
      from jsonb_array_elements_text(coalesce(n.rules -> 'location' -> 'remote_regions', '[]'::jsonb)) as r(region)
      cross join lateral (
        select case r.region when 'poland' then 'poland' when 'europe' then 'europe' when 'worldwide' then 'worldwide' end as word
        union all select case r.region when 'poland' then 'polska' when 'europe' then 'european' when 'worldwide' then 'global' end
        union all select case r.region when 'europe' then 'emea' when 'worldwide' then 'anywhere' end
      ) w
      where w.word is not null
      union
      select word from jsonb_array_elements_text(coalesce(n.rules -> 'location' -> 'remote_words', '[]'::jsonb)) as word
    ) x
  )
  from new n
  union all select n.user_id, 'hybrid_cities', n.rules -> 'location' -> 'hybrid_cities' from new n
  union all select n.user_id, 'salary_min_monthly', n.rules -> 'pay' -> 'min_monthly' from new n
  union all select n.user_id, 'mid_level_without_salary', coalesce(n.rules -> 'pay' -> 'keep_without_pay', 'true'::jsonb) from new n
  union all
  select n.user_id, 'seniorities', (
    select coalesce(jsonb_agg(x.word), '["Senior"]'::jsonb) from (
      select case l.level
        when 'trainee' then 'Trainee' when 'junior' then 'Junior' when 'mid' then 'Mid' when 'senior' then 'Senior'
        when 'lead' then 'Lead' when 'expert' then 'Expert' else 'Manager'
      end as word
      from jsonb_array_elements_text(coalesce(n.rules -> 'level' -> 'accepted', '["Senior"]'::jsonb)) as l(level)
    ) x
  )
  from new n
  union all select n.user_id, 'senior_title_words', '["senior", "lead", "staff", "principal", "expert"]'::jsonb from new n
  union all select n.user_id, 'junior_title_words', '["junior", "entry", "fresher", "intern", "trainee", "graduate"]'::jsonb from new n
  union all select n.user_id, 'required_years_min', '1'::jsonb from new n
  union all select n.user_id, 'required_years_max', coalesce(n.rules -> 'level' -> 'max_years_asked', '6'::jsonb) from new n
  union all select n.user_id, 'accepted_languages', n.rules -> 'languages' -> 'spoken' from new n
  union all
  select n.user_id, 'other_language_names',
    '["polish", "german", "french", "spanish", "italian", "dutch", "czech", "slovak", "hungarian", "romanian", "turkish", "portuguese", "swedish", "norwegian", "danish", "finnish", "mandarin", "chinese", "japanese", "arabic", "hindi"]'::jsonb
  from new n
  union all
  select n.user_id, 'other_language_title_stems',
    '["niemieck", "francusk", "czesk", "wlosk", "hiszpansk", "niderlandzk", "slowack", "wegiersk", "tureck"]'::jsonb
  from new n
  union all select n.user_id, 'cv_skills', n.rules -> 'cv' -> 'skills' from new n
  union all
  select n.user_id, 'ignored_musts',
    '["communication skills", "communication", "teamwork", "team player", "problem solving", "english", "angielski", "język angielski"]'::jsonb
  from new n
  union all
  select n.user_id, 'skill_aliases',
    '{"js": "javascript", "ts": "typescript", "next": "nextjs", "node": "nodejs", "html5": "html", "nextjs": "nextjs", "nodejs": "nodejs", "next.js": "nextjs", "node.js": "nodejs", "reactjs": "react", "restful": "rest", "react.js": "react", "rest api": "rest", "tailwind": "tailwind css", "rest apis": "rest", "material ui": "mui", "material-ui": "mui"}'::jsonb
  from new n
  union all select n.user_id, 'max_posting_age_days', coalesce(n.rules -> 'freshness' -> 'max_days', '0'::jsonb) from new n
  union all
  select n.user_id, 'min_listings_expected',
    '{"No Fluff Jobs": 10, "JustJoin.it": 1, "OnlyFrontendJobs": 10, "SolidJobs": 20, "Bulldogjob": 100, "Pracuj.pl": 10, "theprotocol.it": 5, "Luxoft": 20, "Greenhouse": 50, "Lever": 5, "Ashby": 50}'::jsonb
  from new n
  union all select n.user_id, 'exchange_rates_url', '"https://api.nbp.pl/api/exchangerates/tables/a/?format=json"'::jsonb from new n
  union all select n.user_id, 'hours_per_month_for_hourly_rates', '168'::jsonb from new n
  union all select n.user_id, 'days_per_month_for_daily_rates', '21'::jsonb from new n
  union all select n.user_id, 'months_per_year_for_annual_rates', '12'::jsonb from new n
  union all
  select n.user_id, k.key, k.value
  from new n
  cross join lateral (values
    ('nofluffjobs', coalesce(n.rules -> 'nofluffjobs', '{}'::jsonb) || '{"search_url": "https://nofluffjobs.com/pl", "max_result_pages": 5, "job_url_format": "https://nofluffjobs.com/pl/job/{slug}", "job_page_url_format": "https://nofluffjobs.com/job/{slug}"}'::jsonb),
    ('justjoin', coalesce(n.rules -> 'justjoin', '{}'::jsonb) || '{"api_url": "https://justjoin.it/api/candidate-api/offers", "job_url_format": "https://justjoin.it/job-offer/{slug}", "lookback_days": 10, "page_size": 100}'::jsonb),
    ('onlyfrontendjobs', '{"feed_url": "https://www.onlyfrontendjobs.com/feed.xml"}'::jsonb),
    ('solidjobs', coalesce(n.rules -> 'solidjobs', '{}'::jsonb) || '{"api_url": "https://solid.jobs/public-api/offers/IT", "campaign": "job-shortlist", "page_size": 500}'::jsonb),
    ('bulldogjob', '{"levels": ["senior", "lead"], "listing_url": "https://bulldogjob.pl/companies/jobs/s", "job_url_format": "https://bulldogjob.pl/companies/jobs/{slug}", "page_size": 50, "max_pages": 12}'::jsonb),
    ('pracuj', coalesce(n.rules -> 'pracuj', '{}'::jsonb) || '{"search_url": "https://www.pracuj.pl/praca", "page_size": 50, "max_pages": 3}'::jsonb),
    ('theprotocol', coalesce(n.rules -> 'theprotocol', '{}'::jsonb) || '{"search_url": "https://theprotocol.it/praca", "max_pages": 4, "job_url_format": "https://theprotocol.it/praca/{slug}"}'::jsonb),
    ('luxoft', coalesce(n.rules -> 'luxoft', '{}'::jsonb) || '{"company": "Luxoft", "listing_url": "https://career.luxoft.com/jobs", "job_url_format": "https://career.luxoft.com{path}", "page_size": 100, "max_pages": 3}'::jsonb),
    ('career_pages', jsonb_build_object(
      'greenhouse', coalesce(n.rules -> 'greenhouse', '{}'::jsonb) || '{"api_url": "https://boards-api.greenhouse.io/v1/boards", "path": "/jobs"}'::jsonb,
      'lever', coalesce(n.rules -> 'lever', '{}'::jsonb) || '{"api_url": "https://api.lever.co/v0/postings", "query": "?mode=json", "fallback_api_urls": ["https://api.eu.lever.co/v0/postings"]}'::jsonb,
      'ashby', coalesce(n.rules -> 'ashby', '{}'::jsonb) || '{"api_url": "https://api.ashbyhq.com/posting-api/job-board", "query": "?includeCompensation=true"}'::jsonb
    ))
  ) as k(key, value)
)
insert into settings (user_id, key, value)
select user_id, key, value from restored
on conflict (user_id, key) do update set value = excluded.value;

delete from settings where key in (
  'role', 'location', 'pay', 'level', 'languages', 'cv', 'freshness', 'companies',
  'greenhouse', 'lever', 'ashby', 'rules_changed_at'
);
