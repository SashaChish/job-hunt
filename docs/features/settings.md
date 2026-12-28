# Settings

The page that runs the daily shortlist, decides when the dashboard runs it, and changes what it looks for. Only it starts find_jobs.py and saves the search rules.

## Decisions

- Boards and General show the list on the left and the chosen item's form on the right: a dropdown hides which boards are on, and a list unfolding under its rows gives a board no address.
- A board's switch saves at once and shows no notice, as its position is the confirmation: a toggle waiting for Save leaves a reader unsure whether it took effect. A form keeps its own Save button (.claude/rules/ui.md).
- Every board's card states what a run takes from the Role section (.claude/rules/script.md); only a career page has a field. A fixed set, as the languages, is chips, not free text.
- A section with nothing stored that cannot be read without it starts as a blank form with Save on: an empty settings table is set up from the page, never with a rule's defaults.
- A save sends the section as the page last read or saved it and gets 409 when the stored one is no longer that, so a second tab never overwrites the first.
- A role (a family or the owner's own) keeps the Role lists: Save stores them under the role chosen, which a run looks for. A family as it came is not stored. With unsaved changes the role stays: switching would drop them.
- The scheduler is the dashboard's own, not a launchd job. One job for the whole Mac could be replaced from any copy of the project, and it did not survive a deploy.
- The schedule takes effect at the next time of the day: switched on, or moved, to a time already past, it waits for tomorrow. A save that changes nothing keeps that moment, so a crawl missed while the dashboard was off starts once it is back.
- useRunStatus looks once at the run status before it calls a failed start a failure: a reload of the dev server can cut the request while the run goes on.

## Traps

- After a save, a discard or other lists put on screen, the form is built again under a new key: the lists that keep rows of their own (PillInput, PairInput) read their values only when they are built.
- A number the rules never held reads as a problem on the form, never as its default.
- The last board that is on cannot be switched off, and the server keeps at least one on.
- A run counts as going on only while a process with its pid exists and started within PROCESS_START_SLACK_MS of the record, so a reused pid never holds the page for good.
- Every board is a key of its own in src/core/schemas/boards/, and a test fails on a field that sits elsewhere (the career pages: greenhouse, lever, ashby).
- The id of a field is split at its dots to find its path into the rules, so no part of a path may hold a dot. A board is known by its key (justjoin), never by its name (JustJoin.it).
- A company's token is kept in lower case: a career page knows it by one.
- Only a spelling makes two entries one: React.js stays beside React, because a short name is for the script to know.
