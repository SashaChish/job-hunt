# Settings

The page that runs the daily shortlist, decides when the dashboard runs it, and changes what it looks for. It is the only page that starts find_jobs.py and the only one that saves the search rules.

## Decisions

- Boards and General show the list on the left and the form of the chosen item on the right, and every board and section has an address of its own. A dropdown hides which boards are on, and a list that unfolds under its rows gives a board no address.
- The switch of a board saves at once, and the fields of the board keep their Save button in a separate pane. A toggle that waits for Save leaves a reader unsure whether it took effect, and a checkbox list with its own Save puts two Save buttons on one screen.
- The General tab holds two kinds of rules. The Role section says what to look for and starts from a role family; the other sections say what suits the owner and hold for every role. So any IT role is set from the page, and nothing of a role is written in the script.
- Every board has the same card, in the same order: what the board gives, Search for, Companies to read, and what else a run asks the board from the General tab. Search for is chips of the board's own categories, or words to type with the words of the Role section offered to pick; a board that cannot be asked for anything says what a run reads instead.
- Several of a fixed set are chips, on the boards and on the General tab alike. A chip that is on carries a tick, so the state is not shown by colour alone.
- No field asks for the word of a board or of a language: a level, a language and a region are chips, and a company page lists a token and a name. A stored value that the chips no longer offer is refused on Save and shown as it is stored, as a chip that stays on until it is switched off.
- A word is typed once. The search reads it without case, accents or whatever separates its letters, with the words of one name written together or apart, so frontend, front-end, front end and FrontEnd are one word. A list keeps one entry of several spelled the same, when it is read and when it is saved, and the field refuses another spelling of an entry it holds.
- A section of which nothing is stored, and that cannot be read without it, starts as a blank form with Save on, so an empty settings table is set up from the page. The blank values are what each editor shows empty, never a default of a rule; a board in that state reads Not set up yet in the list. A section stored only in part is a problem, as any other shape that does not fit.
- A save sends the section as the page last read or saved it, and the server refuses it with 409 when the stored section is no longer that, so a save from a second tab never overwrites one from the first. A comparison of values needs no version column, and saves of the owner wait for each other on an advisory lock, as a section without a row has nothing to lock.
- A role family fills the four lists of the Role section in the draft. Nothing is saved until Save, and Discard changes puts the lists back.
- A save of the General tab that changes a value stores when the rules last changed. The next run judges again the postings dismissed before that, so a rule that was widened shows what it opened. A board's switch, search or companies decide only what a run reads, so they judge nothing again.
- The address and the page limits of a board are constants of the script, and how pay is read is the rule module script/pay.py; neither is a rule the page edits. A row of a board holds only what the owner set, and a board with nothing to set has no row.
- The scheduler is the dashboard's own, not a launchd job. One job for the whole Mac could be replaced from any copy of the project, and it did not survive a deploy.
- The schedule may be changed while a run is going on. It takes effect at the next time of the day: switched on, or moved, to a time already past today, it waits for tomorrow (schedules.changed_at). A save that changes nothing keeps that moment, so a crawl missed while the dashboard was off still starts when it is back.
- A control of this page dismisses the notice as soon as a field changes, so that a notice never confirms a state that no longer holds. The switch of a board shows no notice: its position is the confirmation.
- useRunStatus looks once at the run status before it calls a failed start a failure, because a reload of the dev server can cut the request while the run goes on.

## Traps

- After a save, a discard or a role family, the form is built again under a new key. The lists that keep rows of their own (PillInput, PairInput) read their values only when they are built.
- An emptied number field holds null, which the schema refuses. The form says so and sends nothing.
- The switch of the open board is off while its form holds unsaved changes, with the reason under its name, because switching it off would unmount the form and drop them.
- Text typed in an add field of PillInput or PairInput counts as an unsaved change, and Save is refused with a message naming the field until the text is added or cleared. A pasted or edited list keeps its valid entries and names a too long one, which stays in the field.
- The last board that is on cannot be switched off, and the server keeps at least one on.
- A run counts as going on only while a process with its pid exists and started within PROCESS_START_SLACK_MS of the record, so a later process that reuses the pid never holds the page. A record without a pid yet counts while a start may take.
- A number the rules never held reads as a problem ("Enter a whole number"), not as its default. The defaults in RULE_SECTIONS are for keys with a fallback in the script.
- A test in src/core/schemas/boards/ fails on a field that does not sit under the key of its board. Every board is a key of its own: the career pages are greenhouse, lever and ashby.
- The id of a field is split at its dots to find its path into the rules, so no part of a path may hold a dot. A board is known by its key (justjoin), never by its name (JustJoin.it).
- The token of a company is kept in lower case. A career page knows a company by a token in lower case.
- Only a spelling makes two entries one. A short name is for the script to know, so React.js stays beside React in a list while front-end does not stay beside frontend.
- A board whose stored row has the shape of before a migration reads as a problem on its card, and the form gives way to the problem until the migration is applied.
