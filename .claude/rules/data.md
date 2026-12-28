---
paths:
  - "src/server/**/*"
  - "src/pages/**/*"
  - "src/middleware.ts"
  - "src/core/schemas/**/*"
  - "src/core/constants/**/*"
  - "src/core/domain/**/*"
  - "src/core/requests/**/*"
  - "src/core/utils/search/**/*"
---

# Data and endpoints

What one file cannot show: what must change together, and what belongs to whom.

- Every SQL statement is TypeScript under src/server/db: there is no ORM.
- A store function takes the database (a Queryable) and the id of the person as parameters, and imports nothing from astro:env, so a test calls it with its own database. src/server/appDatabase.ts is the one place that reads DATABASE_URL and gives the pool of the process, and its first call starts the scheduler; no test imports it.
- A role is identified by roleKey(identity) in src/core/domain/roleKey/: company, title words and level. It is the key of a status and the only id the status endpoint accepts.
- matches.role_key holds the same key, computed by PostgreSQL with role_key_of() from db/migrations/20261219174310_role_key.sql. role_key_of() mirrors roleKey(): a change to one is made to the other, the SQL side in a new migration, and the parity test in src/server/db/applications/applications.test.ts must pass.
- The identity is made by role_identity and company_key in script/matching.py. A change to either goes with a migration that rewrites the identities in matches.entry and the keys of applications, as db/migrations/20261226140000_identity_short_words.sql does: without it every stored status is orphaned. Check it on a scratch database with the titles of matches: every identity must come out as the new Python makes it, and a second run must change nothing.
- Statuses and their order are declared once, in src/core/constants/applicationStatuses.ts. A status change is one transaction under an advisory lock of the role's key, in setApplication, so that two changes to one role both arrive, the first one included. A status row with no date since falls back to its last change.
- The pool reads a DATE column as text and a bigint as a number (createDatabase, src/server/db/database/), so a query needs no cast for an id, a count or a day.
- A value the app uses from the database or from the browser is validated with Zod first. A time comes back from PostgreSQL as a Date and becomes an ISO string before it reaches a schema or the domain. A value a row does not hold is null.
- The search rules are rows of the settings table. The keys the page may edit are declared once: the general sections in RULE_SECTIONS (src/core/schemas/ruleSections/) and the switch of the boards, declared by BOARD_NAMES. A board's row holds only overrides of its constants; a career page's companies are rows of career_companies, merged in by startCrawl. When a section is saved, every other key is carried through unchanged and is never validated.
- A list of entries keeps one entry of several that are spelled the same: every list reads them through uniqueSpellings (src/core/utils/wordKey), so no migration cleans the rows of before.
- LEVELS, LANGUAGES and REMOTE_REGIONS in src/core/constants/ mirror script/vocab.py: a level, a language or a region added to one is added to the other. The page offers only those, and a stored value outside them is refused.
- countRejectedByDayAndBoard() and searchRejections() apply the rule of foldDay() (src/core/domain/dayReport/) for a role found again on one day in SQL, so a change to that rule changes foldDay() and both queries. Every filtered-out role names the rule that dropped it (`stage`): countRejectedByDayAndBoard() leaves the title rule out, and searchRejections() finds it.
- loadDayHeads() and countRejectedByDayAndBoard() fold the whole history, so each keeps its result per person in a Map of src/server/db/days/, and folds again only when count(*) and max(id) of the runs that ended well change. That holds because such a run is written in one transaction and never rewritten: a new writer of its matches or filtered-out roles, or a migration that rewrites them, needs a restart of the server or a change of the signature.
- searchRejections() mirrors matchesQuery in src/core/utils/search/: every word must occur in the title or the company, with `%`, `_` and `\` read as letters. A change to one is made to the other.
- The memory a crawl gets is the last CRAWL_MEMORY_DAYS (90, src/core/constants/crawl.ts) days. Rows are filtered on read, never deleted. memory.dismissed and memory.rejudged are ids only (string[]); find_jobs.py has no window of its own.
  - finishCrawl sets judged_at to the time the run read the rules (runs.rules_read_at), so a rule saved while the run goes on judges its postings again.
  - A dismissed posting is sent as dismissed only when it was judged since the search rules last changed; one judged before is sent as rejudged and judged again, so a rule that was widened shows what it opened. rules_changed_at is written by writeRuleSection in src/server/db/settings/ when a save changes a value of a general section; a board's switch and the companies followed decide only what a run reads, not what is judged. Both times come from the clock of the database, so startCrawl compares them in SQL. What the day then lists is the rule of is_listed_drop in script/matching.py (docs/features/day.md).
- BOARD_NAMES in src/core/constants/boards.ts mirrors BOARDS in script/sources.py: a board added to one is added to the other, in the same order.
- The daily schedule is one row of the schedules table, read and written in src/server/db/schedules/. isCrawlDue() in src/core/domain/scheduleRule/ is the rule, in the time zone of the row, and the scheduler (src/server/crawl/scheduler/) claims a day with one UPDATE, claimScheduledDay(), so that two instances cannot start the same crawl.
- Each test file makes a database of its own with ownTestDatabase() in src/test/testDatabase.ts and reaches only the server named in TEST_DATABASE_URL, never the database of DATABASE_URL.
- A request from another site cannot change anything, and a new endpoint keeps it so: a state change is POST only, and no endpoint sets CORS headers.
- CRAWL_TOKEN guards only the two crawl endpoints, checked in constant time by refuseCrawl() in src/server/crawl/crawlAccess/. With no token configured they answer 503.
- A new endpoint reads its body with readJsonBody and answers with jsonResponse (src/server/http.ts), and its call in src/core/requests decides by the response code and validates the answer with Zod.
