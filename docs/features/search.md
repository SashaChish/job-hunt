# Search

The listed roles with filters and sorting. Typing two or more letters also searches the roles that were filtered out and shows why each was dropped.

## Decisions

- The filtered-out roles are searched only with a query, on the server, so the page is not buried by hundreds of rows nobody asked for.
- The search also finds the roles the title rule dropped, with the reason. So a word the role lacks can be seen in the results and added to the titles on Settings.

## Traps

- The listed roles are filtered in the browser over every row the page was rendered with; the page is not paged. The filtered-out roles, a few dozen to a few hundred a day since the title rule drops are stored too, stay on the server.
- A role dropped before a change of the rules and dropped again from its listing keeps the entry of the day that first dropped it, with the reason of that day. A run lists such a role again only when it opens its job page.
- `searchRejections` mirrors `matchesQuery`, with `%`, `_` and `\` read as letters: a change to one is made to the other, as .claude/rules/data.md says.
