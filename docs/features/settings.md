# Settings

The Settings page runs the daily shortlist, decides when the dashboard runs it, and changes what it looks for. It is the only page that starts find_jobs.py and the only one that saves the search rules.

The map of the whole project, with the bodies of the endpoints, is in [architecture.md](../architecture.md).

## How it is built

### Three tabs with one address each

The tabs are links, each with an address of its own, and not tabs that switch in place. Run is at `/settings`. Boards and General each hold a list, under `/settings/boards` and `/settings/general`.

- `src/pages/settings/index.astro` renders the Run tab. `boards/index.astro` and `general/index.astro` render the list of their tab, and `boards/[board].astro` and `general/[section].astro` one board or one section each. An unknown board or section is rewritten to /404.
- `SettingsTabs.astro` draws three links: Run, Boards and General. The tab that is open has `aria-current="page"`.
- `SettingsScreen.astro` wraps itself in BaseLayout and reads only what its tab needs from the database: the latest runs and the schedule on Run, the rules on the other two.
- The Run tab holds two islands, RunControl and ScheduleControl.
- The addresses of the sections from before they moved under General answer 301 to their new ones, through `redirects` in astro.config.mjs.

### A list beside a form

Boards and General have the same layout: the list on the left, the form of the item chosen in it on the right.

- The name of an item is a link to its address. On the address of the list no item is named and the first one is open: its row is marked `aria-current="true"`. On the address of an item its row is marked `aria-current="page"`.
- Below 900px only one of the two is shown, as the `data-view` of `.settings-split` says: the list on the address of the list, the form on the address of an item, with a back link at the top left. On the list page of a phone no row is highlighted.
- The list of General is `SettingsList.astro`, with the note of each section. It is not an island.

### A board is a rule section

Each board declares once what a run asks of it, and a board that needs more adds it on its own line.

- Every board is one line in src/core/schemas/boards/, keyed by its name: its key, and its fields. A board with nothing to set has an empty list. A name added to BOARD_NAMES without its line does not compile.
- A board is a rule section with an on/off state. `BOARD_SECTIONS` holds each board as a `RuleSection`, so the form, the endpoint and the store read a board as they read a general section. `BOARD_SWITCH_SECTION` is the one section about boards that is not a board's own: `disabled_boards`. `ruleSectionOf(id)` finds the switch, a board or a general section.
- A board gets a field, a note or a rule across its fields on its line. A new kind of control is one `FieldKind` and one case in RuleFieldInput.
- The id of a field is its path into the rules, `nofluffjobs.categories`. The fields kept theirs when they left Search terms, so nothing in the stored rules moved.

### The Boards tab

BoardsPanel is one island for the list and the card of the open board, so that a switch reaches the card and a save reaches the row.

- A row holds the switch of the board and, as a link, its name and one line on what it is asked for (boardSummary): two entries of a list, then how many more. A board that is off is dimmed, and its line starts with "Off. ".
- The switch saves at once. useBoardSwitches shows the change before the server answers and takes it back when the save fails, with the reason under the list. While a save is in flight every switch is off, so that two changes cannot cross.
- The card of the open board has three states: its form, RuleSectionCard, which renews the line of the row after a save; a card that says the board is switched off and how to switch it on; a card that says the board has nothing to set.
- A `disabled_boards` that is not in the expected shape is an error above the list, and every switch is off.

### The General tab

The seven sections are declared once, in RULE_SECTIONS in `src/core/schemas/ruleSections/`: an id, a title, a note, and fields whose id is also the path into the search rules. They are titles, location, salary, seniority, language, cv-match and freshness.

A section is a form with one Save button, and it is saved as a whole.

- RuleSectionCard keeps the stored values and the draft apart. Save is enabled only while the two differ, and Discard changes puts the draft back.
- RuleFieldInput gives each field the control that fits its kind: PillInput for a list of entries, TextField, NumberField or Checkbox.
- On Save, the form checks the draft with the schema of the section before anything is sent. A problem is shown next to the buttons. The server then checks again through POST /api/settings, saves the section among the rules in the database and answers with the stored values.
- A save that worked is confirmed by a Snackbar in the top right corner of the window: "Saved. The next run uses these values." One that failed says why next to the buttons.
- When a section of the stored rules is not in the expected shape, the form is replaced by an ErrorNotice that names the problem.
- The browser asks before the page is left while the draft differs from the stored values (useUnsavedChangesGuard).

### The Run tab

- RunControl shows the latest run: a button to start one, the state with an icon and a label, the last few runs, and a link to Today after a run that finished.
- useRunStatus holds that status. While a run is going on it asks GET /api/run-status every two seconds. After three answers in a row that fail, it says that the server cannot be reached and stops asking.
- A start goes through POST /api/run. A run that is already going on, a script that ended at once, or a dashboard without a crawl token, is shown as an error under the button. When the request itself fails, the hook looks once at the run status before it calls the start a failure, because a reload of the dev server can cut the request while the run goes on.
- A run that ends while the tab is following it is announced by a Snackbar (runEndedNotice in utils/runText/): success when it finished, with a link to Today; warning when it was interrupted; danger when it failed, with "Run again".

### The daily schedule

- ScheduleControl is a form with a checkbox, a time and Save. It goes through POST /api/schedule, which saves the schedule in the database and answers it with its time zone, shown under the form.
- The scheduler of the dashboard (src/server/crawl/scheduler/) starts the crawl when the time has come and the dashboard is running. It must be running at that time: if it was not, the run starts when it is back.
- The schedule may be changed while a run is going on. It takes effect at the next time of the day.

### The notice

A control of this page calls useAppStore((state) => state.showNotice), the store in src/core/state, to show a notice, and dismisses it as soon as a field changes, so that a notice never confirms a state that no longer holds. The switch of a board shows no notice: its position is the confirmation, as the change of a status.

## Decisions

The date is that of the commit that brought a decision in. The reason is given where the code holds it.

- 2026-12-16: nine tabs with one address each, as links. A view has an address of its own, which is the rule for every view of the dashboard. Leaving a rule tab is then a navigation, so the browser asks before a form with unsaved changes is lost. (82dfade)
- 2026-12-16: the sections the page may edit are declared once, in RULE_SECTIONS, and every other key of the rules is carried through unchanged and never validated. (84d6f99)
- 2026-12-16: a list of entries is edited as pills, in PillInput. (82dfade)
- 2026-12-17: a save that worked is confirmed by a Snackbar. One that failed says why next to the buttons. (50c5d6e)
- 2026-12-17: the notice of the snackbar lives in the one zustand store of the dashboard, a slice in src/core/state, which keeps it in session storage. The page that follows takes the notice over with the time it had left, and the storage is per tab, so a notice never turns up in another tab. (965b23d)
- 2026-12-19: the rules and the schedule are rows of the database, and the scheduler of the dashboard replaces the LaunchAgent. One job for the whole Mac could be replaced from any copy of the project, and it did not survive a deploy. The endpoint no longer answers 409 during a run, because nothing replaces a job any more. (df82514)
- 2026-12-21: three tabs, Run, Boards and General, in place of nine. The owner asked for these three. The fields of seven boards sat under Search terms, two tabs away from the switch of their board. The guidance that was weighed is in plans/research/settings-page.md.
- 2026-12-21: Boards and General put the list on the left and the form of the chosen item on the right, and every board and section keeps an address of its own. A dropdown hides which boards are on, and a list that unfolds under its rows gives a board no address.
- 2026-12-21: a board is a rule section with an on/off state, declared on one line keyed by its name. The form, the endpoint and the store are then the same for a board as for a general section, and a name in BOARD_NAMES without its line does not compile.
- 2026-12-21: the switch of a board saves at once, and the fields of the board keep their Save button, in a separate pane. A toggle that waits for Save leaves a reader unsure whether it took effect, and a checkbox list with its own Save puts two Save buttons on one screen.
- 2026-12-21: Search terms keeps its two title fields and becomes Titles, because the fields of the boards leave it. Its address and those of the other sections move under /settings/general; the old ones answer 301.

## Traps

- An island receives its props as JSON. RuleSectionCard takes a sectionId and not the section, because JSON does not carry a Zod schema.
- After a save, the form is built again under a new key. That resets the lists that keep rows of their own.
- An emptied number field holds null, which the schema refuses. The form says so and sends nothing.
- The last board that is on cannot be switched off, and the server keeps at least one on.
- A run counts as interrupted after an hour even while its process still exists, so a reused pid cannot block the page for good.
- A number the rules never held reads as a problem ("Enter a whole number"), not as its default. The defaults in RULE_SECTIONS are for keys with a fallback in the script.
- A test in src/core/schemas/boards/ fails on a field that does not sit under the key of its board. A board whose settings are under another key, as the company career pages are under career_pages, must first declare where they are.
- The id of a field is split at its dots to find its path into the rules. A board name has dots (JustJoin.it), so a setting per board that is keyed by name, like min_listings_expected, cannot be a field.
