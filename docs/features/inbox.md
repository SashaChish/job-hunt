# Inbox

Every listed role that has no status yet, newest first, with a warning when the data needs a look. It is the page a new day shows up on first.

## Decisions

- A role leaves the inbox only when it gets a status. There is no "seen" state: an unread role stays until it is judged.
- A note typed on an Inbox card sets no status, and a role whose status is cleared comes back here with its note.

## Traps

- A malformed filtered-out role is not named here, because the Inbox page does not read the filtered-out roles; the Day page of its date names it.
- "Not today" compares the date of the latest run with the local date (`todayLocalDate`), not with the time the server runs in.
- When the statuses cannot be read, every role would look unjudged, so the notice says that statuses cannot be shown instead of listing them all as new.
