---
paths:
  - "script/**/*"
---

# The script

## What it is

- find_jobs.py, crawl_api.py and their modules are Python 3.9 or later with the standard library only, with no packages and no linter: keep them in their own style.
- The tests are unittest beside the script (script/test_*.py), and each makes up every answer it needs: no test calls a board, the bank or a dashboard.
- The script keeps no state and writes no file: it takes its rules and its memory from the dashboard and reports what it found, both in script/crawl_api.py. The window of the memory is the dashboard's alone: the script filters nothing by age.

## A run

- The script runs only when the dashboard starts it. Started by hand, it says why it cannot run and exits with 1.
- A SIGTERM or a SIGINT ends a run as interrupted. A sleep of the Mac ends it as interrupted with slept in its end, which gives the day its crawl again (docs/features/settings.md).
- A run asks for its time through script/run_clock.py, never time.monotonic() on its own: that clock stands still while the Mac sleeps, so a deadline alone never sees a sleep.
- The dashboard starts find_jobs.py with the first python3 on the PATH of the server, else /usr/bin/python3.

## A check that starts a run

- A check that starts a run must not let it read the real job boards: in the copy, switch off every board the check does not need and point the address of each board, fallback_api_urls included, at a server of the check. Start the run with POST /api/run on the server of the copy, stop it with SIGTERM sent to the pid of its run record, and bound the check with a timeout.
- A run still asks the bank for the exchange rates: that address is a constant no row overrides.

## Boards

- A board is a module of script/boards/, listed in BOARDS in script/sources.py. A board added there is added to BOARD_NAMES in src/core/constants/boards.ts, in the same order, and is declared in src/core/schemas/boards/ as a search board, a company page or a career page.
- A company page is the site of one company, asked for the words like a search board. A career page is also named in CAREER_BOARD_KEYS and in the check of career_companies.board.
- Every board is asked for the words of the Role section, so that the owner keeps one list: a board with a text search for the words a title must contain, and a board asked for values of its own for those and for the skills that make the role.
- A board whose search is not a text gets an adapter in its reader, fed by a table in script/vocab.py named after the board: a word the table does not name is not asked for there. With no value at all the board is not read and the run says why, because an empty search would read the whole board or nothing; Bulldogjob then reads every role at the levels accepted.
- A career page is asked for nothing: startCrawl puts the companies followed in career_companies under its key of the rules.
- What a reader is built around (BOARD_CONSTANTS in script/sources.py) is not a rule the page edits. A row of the settings table with the key of a board may override one, which is how a check points a board elsewhere; EXCHANGE_RATES_URL is a constant that no row overrides.
- Pracuj.pl gives at most 300 ads on a page, whatever `rop` asks, and pages on by what it gave. pracuj_listings so reads a word until the groups read reach the count the page names (groupedOffersTotalCount): a reader that ends on a short page loses every ad past the first page.

## The words

- The words the script needs to read a board, a title or an ad are in script/vocab.py. The ladder (LEVELS), the languages and the regions are mirrored by src/core/constants/levels.ts, languages.ts and remoteRegions.ts, and one added to either is added to the other.
- Two places in script/matching.py name words of their own and stay: role_identity, which names the statuses stored, and the patterns that find a language an ad asks for.
- A word is read through key in script/vocab.py and through nothing else; spell_key is the same without the short names. src/core/utils/wordKey is its copy for the dashboard, and the test beside it runs the Python on the same words.
- The identity of a role is the one exception: it names the statuses stored, so it changes only with them, by a migration (.claude/rules/data.md).

## Settings

- SETTINGS_KEYS in script/sources.py names the rows a run needs, and every setting comes from the settings table of the dashboard. A run whose rules lack one of these rows fails with its name.
- A key inside a row is not checked: a reader that lacks one reports its board as unread with a KeyError.
- How pay is read and converted is the rule module script/pay.py.

## The pool of the career pages

- After the boards, while the deadline allows, script/career_pool.py refreshes the pool with what the start answer names in careerPool: it tries each candidate company on all three career pages, switched on or not, and checks each page listed again.
- Every host answering 404 or 410 means no page, as each platform answers for a token it does not know. A candidate is reported as probed only when every page gave such a final answer, so one cut by an error is offered again.
- A failure of this step never fails the run, and the dashboard decides how many companies a run tries (CAREER_PROBES_PER_RUN, src/core/constants/crawl.ts).
