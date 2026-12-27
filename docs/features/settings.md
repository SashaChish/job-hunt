# Settings

The page that runs the daily shortlist, decides when the dashboard runs it, and changes what it looks for. It is the only page that starts find_jobs.py and the only one that saves the search rules.

## Decisions

- Boards and General show the list on the left and the form of the chosen item on the right: a dropdown hides which boards are on, and a list that unfolds under its rows gives a board no address.
- The switch of a board saves at once: a toggle that waits for Save leaves a reader unsure whether it took effect. A form keeps its own Save button (.claude/rules/ui.md).
- The switch of a board shows no notice: its position is the confirmation.
- Every board's card states what a run asks for and takes from the Role section (.claude/rules/script.md); only a career page has a field, the companies to read. A fixed set, as the languages, is chips, never free text.
- A section of which nothing is stored, and that cannot be read without it, starts as a blank form with Save on: an empty settings table is set up from the page, never with the defaults of a rule.
- A save sends the section as the page last read or saved it and is refused with 409 when the stored one is no longer that, so a save from a second tab never overwrites one from the first.
- The scheduler is the dashboard's own, not a launchd job. One job for the whole Mac could be replaced from any copy of the project, and it did not survive a deploy.
- The schedule takes effect at the next time of the day: switched on, or moved, to a time already past today, it waits for tomorrow. A save that changes nothing keeps that moment, so a crawl missed while the dashboard was off still starts when it is back.
- useRunStatus looks once at the run status before it calls a failed start a failure, because a reload of the dev server can cut the request while the run goes on.

## Traps

- After a save, a discard or a role family the form is built again under a new key: the lists that keep rows of their own (PillInput, PairInput) read their values only when they are built.
- A number the rules never held reads as a problem on the form, never as its default.
- The last board that is on cannot be switched off, and the server keeps at least one on.
- A run counts as going on only while a process with its pid exists and started within PROCESS_START_SLACK_MS of the record, so a reused pid never holds the page for good.
- Every board is a key of its own in src/core/schemas/boards/, and a test fails on a field that sits elsewhere: the career pages are greenhouse, lever and ashby.
- The id of a field is split at its dots to find its path into the rules, so no part of a path may hold a dot. A board is known by its key (justjoin), never by its name (JustJoin.it).
- The token of a company is kept in lower case: a career page knows a company by a token in lower case.
- Only a spelling makes two entries one. React.js stays beside React in a list, because a short name is for the script to know.
