# Applications

Applications lists every role that has a status, grouped by status, the role that has waited longest first. A role is flagged for follow-up after seven days in one waiting status.

The map of the whole project is in [architecture.md](../architecture.md).

## How it is built

- `src/pages/applications.astro` renders the screen from `@/features/applications`. `ApplicationsScreen.astro` reads the days without their filtered-out roles with `loadDayHeads` and the statuses with `readApplications`, builds the roles with `collectRoles`, and hands them to one island, ApplicationsBoard.
- ApplicationsBoard keeps the statuses in `useApplications` (src/core/hooks), the hook Search uses too. A change is saved through `saveStatus` in src/core/requests and POST /api/status, which accepts only a key that a run listed (`roleExists`, one query on `matches.role_key`), and the board is regrouped at once.
- `splitByState` (utils/statusGroups.ts) builds the groups in the order of the statuses: the open ones (saved, applied, reply, interview) first, then the closed ones (offer, rejected, not interested). Inside a group the roles are sorted by the date they entered that status, the oldest first, with `statusSince`.
- StatusSummary links to each group. OpenStatusGroups and ClosedStatusGroups render the groups, ApplicationGroup one group and ApplicationRow one role with its status select and its note.
- When any role has waited `FOLLOW_UP_AFTER_DAYS` days or more, a notice above the groups says how many.

## Decisions

- The page lists every role of the history that has a status, not only those of the latest run, so a role found weeks ago stays in view.
- Statuses and their order are declared once, in src/core/constants/applicationStatuses.ts.

## Traps

- An island receives its props as JSON, so the items are plain rows (`toApplicationItems`), not the tracked roles.
- A status written before statuses were dated has no date; it falls back to its last change.
