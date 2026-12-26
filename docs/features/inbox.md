# Inbox

Every listed role that has no status yet, newest first, with a warning when the data needs a look. It is the page a new day shows up on first.

## Decisions

- A role leaves the inbox only when it gets a status. There is no "seen" state: an unread role stays until it is judged. A role given a status on the page stays on it until the page is opened again, so the change can be taken back, while the count of To review follows at once.
- The roles to review are one island (ReviewSection), and every list of roles on the Day page is one too (MatchList): a first day lists hundreds of roles, and one island per card hydrated each with its own store of statuses.
- A note typed on an Inbox card sets no status, and a role whose status is cleared comes back here with its note.

## Traps

- A malformed filtered-out role is not named here, because the Inbox page does not read the filtered-out roles; the Day page of its date names it and shows the others.
- "Not today" compares the date of the latest run with the local date (`todayLocalDate`), not with the time the server runs in.
- Statuses are read row by row. A role whose stored status cannot be read would look unjudged, so it is left out of To review and the notice names how many statuses are affected; Applications, Search and the Day page show the same problem.
- Matches and filtered-out roles are read entry by entry too: a malformed entry is left out of its day and named, and the rest of the day is shown.
