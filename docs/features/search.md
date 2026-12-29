# Search

The listed roles with filters and sorting. Typing two or more letters also searches the roles that were filtered out and shows why each was dropped.

## Decisions

- The filtered-out roles are searched only with a query, on the server, so the page is not buried by hundreds of rows nobody asked for.
- The search also finds the roles the title rule dropped, so a word the role lacks can be seen in the results and added to the titles on Settings.
- The list is paged in the island, and the page is part of the address beside the filters, written with them by `replaceState`: every listed role reaches the browser for the filters and the sort, and Back leaves the page instead of stepping through its pages.
- The card of the list stops at the window and its rows scroll inside it, so the pager is in view on any screen. It is never stretched to the window: a page whose rows are shorter leaves no empty space under them.
- The page is as high as the window, and what lies under its head, the card of the list and the card of the filtered-out roles, scrolls inside `.search-screen`: the card then stops at the window without a number for the height of the head.
- A page turned rewinds the list to its first row and moves the focus to it, so Tab continues into the new rows: the focus left on the pager would skip them.
- The page count, the states of the filtered-out search and the pager are one row under the table, and none of them is repeated above the list.

## Traps

- The sticky header takes the `thead` as well as the `th`: with the `th` alone it scrolled away in Chrome 145.
