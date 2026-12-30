# Review

Every listed role that has no status yet, newest first, with a warning when the data needs a look. The Dashboard shows its first three.

## Decisions

- A role leaves Review only when it gets a status. There is no "seen" state: an unread role stays until it is judged.
- A role given a status stays in the list until the page is opened again, so the change can be taken back; the count of To review follows at once.
- The roles to review are one island, ReviewSection, as is every list of roles on the Day page: a first day lists hundreds of roles, and one island per card hydrated each with its own store of statuses.

## Traps

- A malformed status or entry is left out of its list and named in the notice, never shown as if it were whole. Review does not read the filtered-out roles: the Day page of their date names them.
- A role whose stored status cannot be read would look unjudged, so it is left out of To review and the notice says how many are.
- NoteEditor is fit-content wide: with max-content the whole note was its least width, and a long note ran out of the match card. The Note column of Search gets its 150px from a wrapper of its own.
