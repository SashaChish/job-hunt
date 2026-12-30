# Search

The listed roles with filters and sorting, each with the time in its status and its note. A role is flagged for follow-up after seven days in one waiting status. Typing two or more letters also searches the roles that were filtered out and shows why each was dropped.

## Decisions

- The filtered-out roles are searched only with a query, on the server, so the page is not buried by hundreds of rows nobody asked for.
- The search also finds the roles the title rule dropped, so a word the role lacks can be seen in the results and added to the titles on Settings.
- The list is paged in the island, and the page is part of the address beside the filters, written with them by `replaceState`: every listed role reaches the browser for the filters and the sort, and Back leaves the page instead of stepping through its pages.
- The card of the list stops at the window and its rows scroll inside it, so the pager is in view on any screen. It is never stretched to the window: a page whose rows are shorter leaves no empty space under them.
- The page is as high as the window, and what lies under its head, the card of the list and the card of the filtered-out roles, scrolls inside `.search-screen`: the card then stops at the window without a number for the height of the head.
- A page turned rewinds the list to its first row and moves the focus to it, so Tab continues into the new rows: the focus left on the pager would skip them.
- The page count, the states of the filtered-out search and the pager are one row under the table, and none of them is repeated above the list.
- Status since sorts by how long a role has had its status, the longest waiting first and a role without a status last, whichever way; with the Status filter it gives one status in waiting order.
- A role is flagged for follow-up after seven days in one waiting status: the Dashboard names the ones waiting longest, and this list says which they all are.
- The note, in its cell and on a match card, is NoteEditor: two lines that open a dialog with the whole note and its Save button, the only way a note is saved.
- A status change that moves a row, out of the list or onto another page, leaves the focus on its select or on the select of its neighbour: a row moved in the DOM loses the focus.
- The page is 1360px wide at most, where the others stop at 1160px, and Mode, CV match, Found, Status since and Status take the width of their content and no more, so the Role column keeps a title on two lines.
- The Note column is as wide as the widest note of the page, up to 150px; Salary and CV match are cut at three lines with the whole text on hover: nine columns, and none may make the row taller.

## Traps

- The sticky header takes the `thead` as well as the `th`: with the `th` alone it scrolled away in Chrome 145.
- The two-line cut of NoteEditor is the vendor-prefixed clamp of WebKit, which stylelint accepts here: the unprefixed `line-clamp` is not in Chrome 145.
