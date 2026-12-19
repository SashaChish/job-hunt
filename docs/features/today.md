# Today

Today is the inbox: every listed role that has no status yet, newest first, with a warning when the data needs a look. It is the page a new day shows up on first.

The map of the whole project is in [architecture.md](../architecture.md).

## How it is built

- `src/pages/index.astro` renders the screen from `@/features/today`. `TodayScreen.astro` wraps itself in BaseLayout and, on every request, reads the days without their filtered-out roles with `loadDayHeads` (src/server/db/days.ts) and the statuses with `readApplications`, in parallel. The roles come from `collectRoles(days)`.
- `summarizeToday` (utils/todaySummary.ts) splits the roles: the ones without a status are the inbox (`toReview`), sorted newest first with `newestRoleFirst`; the rest are counted as in progress or as waiting too long (`isWaitingTooLong`, seven days in one status).
- Each role in the inbox is a MatchCard from src/components, with its StatusControl island, so a status is set where the role is read. Once it has a status the role leaves the inbox at the next load and appears on Applications.
- ProgressSummary shows how many roles are in progress and how many have waited too long, with a link to Applications.
- `runNotices` (utils/runNotices.ts) lists what is wrong, in the order it should be read: no run yet, the last run was not today, boards the last run could not read, a day whose runs, boards or matches are stored in an unexpected shape (`unreadableDays` of `loadDayHeads`), and a statuses table that is not in order. RunNotices.astro renders them. The function takes the plain shape it needs (`{ date, problem }`) and imports nothing from the server.

## Decisions

- A role leaves the inbox only when it gets a status. There is no "seen" state: an unread role stays until it is judged.
- The data is read on every request, so a new day needs no build or restart.

## Traps

- A malformed filtered-out role is not named here, because Today does not read the filtered-out roles; the Day page of its date names it.
- "Not today" compares the date of the latest run with the local date (`todayLocalDate`), not with the time the server runs in.
- When the statuses cannot be read, every role would look unjudged, so the notice says that statuses cannot be shown instead of listing them all as new.
