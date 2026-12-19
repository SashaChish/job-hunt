# Settings

The Settings page runs the daily shortlist, decides when the dashboard runs it, and changes what it looks for. It is the only page that starts find_jobs.py and the only one that saves the search rules.

The map of the whole project, with the bodies of the endpoints, is in [architecture.md](../architecture.md).

## How it is built

### Nine tabs with one address each

The tabs are links, each with an address of its own, and not tabs that switch in place. The Run tab is at `/settings`. Every rule section of the search rules has a tab at `/settings/<section>`: boards, search-terms, location, salary, seniority, language, cv-match and freshness.

- `src/pages/settings/index.astro` renders the Run tab. `src/pages/settings/[tab].astro` checks the tab against SECTION_IDS and rewrites an unknown one to /404.
- `SettingsTabs.astro` draws the tabs from RULE_SECTIONS: Run first, then every section by its title. The tab that is open has `aria-current="page"`.
- `SettingsScreen.astro` wraps itself in BaseLayout and reads only what its tab needs from the database: the latest runs and the schedule on the Run tab, the rules on any other.
- The Run tab holds two islands, RunControl and ScheduleControl. A rule tab holds one, RuleSectionCard.

### A rule tab

The eight sections are declared once, in RULE_SECTIONS in `src/core/schemas/ruleSections.ts`: an id, a title, a note, and fields whose id is also the path into the search rules. The tabs, the form and the endpoint are built from that list, so a section is added there and nowhere else.

A tab is a form with one Save button, and a section is saved as a whole.

- RuleSectionCard keeps the stored values and the draft apart. Save is enabled only while the two differ, and Discard changes puts the draft back.
- RuleFieldInput gives each field the control that fits its kind: PillInput for a list of entries, BoardsInput for the boards, TextField, NumberField or Checkbox.
- On Save, the form checks the draft with the schema of the section before anything is sent. A problem is shown next to the buttons. The server then checks again through POST /api/settings, saves the section among the rules in the database and answers with the stored values.
- A save that worked is confirmed by a Snackbar in the top right corner of the window: "Saved. The next run uses these values." One that failed says why next to the buttons.
- When a section of the stored rules is not in the expected shape, the form is replaced by an ErrorNotice that names the problem.
- The browser asks before the page is left while the draft differs from the stored values (useUnsavedChangesGuard).

### The Run tab

- RunControl shows the latest run: a button to start one, the state with an icon and a label, the last few runs, and a link to Today after a run that finished.
- useRunStatus holds that status. While a run is going on it asks GET /api/run-status every two seconds. After three answers in a row that fail, it says that the server cannot be reached and stops asking.
- A start goes through POST /api/run. A run that is already going on, a script that ended at once, or a dashboard without a crawl token, is shown as an error under the button. When the request itself fails, the hook looks once at the run status before it calls the start a failure, because a reload of the dev server can cut the request while the run goes on.
- A run that ends while the tab is following it is announced by a Snackbar (runEndedNotice in utils/runText.ts): success when it finished, with a link to Today; warning when it was interrupted; danger when it failed, with "Run again".

### The daily schedule

- ScheduleControl is a form with a checkbox, a time and Save. It goes through POST /api/schedule, which saves the schedule in the database and answers it with its time zone, shown under the form.
- The scheduler of the dashboard (src/server/crawl/scheduler.ts) starts the crawl when the time has come and the dashboard is running. It must be running at that time: if it was not, the run starts when it is back.
- The schedule may be changed while a run is going on. It takes effect at the next time of the day.

### The notice

A control of this page calls useAppStore((state) => state.showNotice), the store in src/core/state, to show a notice, and dismisses it as soon as a field changes, so that a notice never confirms a state that no longer holds.

## Decisions

The date is that of the commit that brought a decision in. The reason is given where the code holds it.

- 2026-12-16: nine tabs with one address each, as links. A view has an address of its own, which is the rule for every view of the dashboard. Leaving a rule tab is then a navigation, so the browser asks before a form with unsaved changes is lost. (82dfade)
- 2026-12-16: the sections the page may edit are declared once, in RULE_SECTIONS, and every other key of the rules is carried through unchanged and never validated. (84d6f99)
- 2026-12-16: a list of entries is edited as pills, in PillInput. (82dfade)
- 2026-12-17: a save that worked is confirmed by a Snackbar. One that failed says why next to the buttons. (50c5d6e)
- 2026-12-17: the notice of the snackbar lives in the one zustand store of the dashboard, a slice in src/core/state, which keeps it in session storage. The page that follows takes the notice over with the time it had left, and the storage is per tab, so a notice never turns up in another tab. (965b23d)
- 2026-12-19: the rules and the schedule are rows of the database, and the scheduler of the dashboard replaces the LaunchAgent. One job for the whole Mac could be replaced from any copy of the project, and it did not survive a deploy. The endpoint no longer answers 409 during a run, because nothing replaces a job any more. (df82514)

## Traps

- An island receives its props as JSON. RuleSectionCard takes a sectionId and not the section, because JSON does not carry a Zod schema.
- After a save, the form is built again under a new key. That resets the lists that keep rows of their own.
- An emptied number field holds null, which the schema refuses. The form says so and sends nothing.
- The last board that is on cannot be switched off, and the server keeps at least one on.
- A run counts as interrupted after an hour even while its process still exists, so a reused pid cannot block the page for good.
- A number the rules never held reads as a problem ("Enter a whole number"), not as its default. The defaults in RULE_SECTIONS are for keys with a fallback in the script.
