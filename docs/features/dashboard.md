# Dashboard

The first page: the main action and what needs the owner today. Only it starts find_jobs.py by hand.

## Decisions

- Run now and the last runs are here; the daily schedule stays on Settings → Script.
- The line beside Run now shows the run going on, or else the next scheduled run. The newest run is the first row of Last runs, so it is not repeated there.
- A row of Last runs is one line, and its whole text is in the tooltip (data-tooltip-plain): five wrapped runs pushed the roles to review out of view.
- The boards the last run could not read are named in the Run card until a run starts on the page, as the warning belongs to the run before.
- To review shows three roles. A role given a status leaves at once and the next one takes its place, with Undo in the snackbar. Review keeps a judged role until it is opened again.
- The island of To review gets every role to review, so the next one comes in without a request.
- In progress lists the open roles, longest in their status first; one waiting seven days or more is marked Follow up. Each links to Search filtered by its title and status.
- useRunStatus looks once at the run status before it calls a failed start a failure: a reload of the dev server can cut the request while the run goes on.

## Traps

- A role that leaves To review takes its status select out of the page, so the focus moves to the select that takes its place, or to the heading when none is left.
- The tooltip script draws a warning sign on a line that does not start with a number. A target whose text is no warning carries data-tooltip-plain.
