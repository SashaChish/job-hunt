# Theme

The dashboard takes every colour from one theme, `src/styles/tokens.css`: a palette of twelve tones of one warm hue, and the roles that a component styles with. The base of the pages stays grey, and the palette goes on small things: links, focus rings and chart bars, and as a tint on the cells of the History calendar. The palette was sampled from a brown brand palette on Pinterest: https://www.pinterest.com/pin/1121044532276257931/. The interface follows Radix Themes with a brown accent: https://www.radix-ui.com/themes/playground.

## The palette

The number rises as the tone darkens. The last two columns are the WCAG contrast ratio of the tone against the surface of a card, `#ffffff` in light mode and `#191919` in dark mode.

| Tone | Value | Reads as | On white | On the dark surface |
|---|---|---|---|---|
| `--brown-50` | `#f9f3ee` | cream | 1.10 | 15.98 |
| `--brown-100` | `#f1e4dc` | cream | 1.24 | 14.12 |
| `--brown-200` | `#e8c0ab` | sand | 1.67 | 10.51 |
| `--brown-300` | `#dd9b7a` | peach | 2.32 | 7.57 |
| `--brown-400` | `#d67649` | apricot | 3.21 | 5.48 |
| `--brown-450` | `#d35b24` | ember | 3.97 | 4.43 |
| `--brown-500` | `#c15421` | burnt orange | 4.61 | 3.82 |
| `--brown-600` | `#a24419` | rust | 6.22 | 2.83 |
| `--brown-700` | `#783415` | dark rust | 9.13 | 1.93 |
| `--brown-800` | `#592711` | umber | 12.19 | 1.44 |
| `--brown-900` | `#3f1c0d` | cocoa | 15.18 | 1.16 |
| `--brown-950` | `#211009` | espresso | 18.38 | 1.05 |

Which tone for which job:

- A mark that has to stand out on both surfaces takes `--brown-450`. It is the only tone that clears 3:1 on both.
- Text on a light surface takes a tone from 600 up. Text on the dark surface takes a tone up to 300.
- A fill under text takes a tone up to 300 with dark ink, or from 500 up with light ink. `--brown-400` is a mark or a bar, never a fill under text: no ink reads on it by both WCAG and APCA.

Some colours lie outside the palette on purpose: the blue of the second series of a chart, the blue and the green of the info and the success notices, because a notice of that kind has to be blue and green, and the fixed status colours `--critical` and `--warning`.

## The roles

tokens.css declares every role with its value in light mode and, where it differs, in dark mode.

| Role | Used for |
|---|---|
| `--page`, `--surface` | the background of the window; cards, panels and controls |
| `--ink`, `--ink-secondary` | text; secondary text, such as labels and counts |
| `--grid`, `--axis` | chart gridlines and the lines between table rows; the baseline of a chart and a table head |
| `--border`, `--hover-wash` | the edge of a card or a panel; the background of a hovered row, link or button |
| `--control-edge` | the edge of a field, a select, a chip, a pill and a switch |
| `--link`, `--accent` | link text; the focus ring, a checked checkbox, a switch that is on, a pressed chip and the pill being edited |
| `--soft-fill`, `--soft-fill-hover`, `--soft-ink` | the accent tint behind the main button and a pressed chip, and on hover; its text |
| `--critical`, `--warning` | a failure, such as an error message, a failed run or a follow-up due; a state that waits, such as a run going on or interrupted |
| `--notice-info` to `--notice-danger`, and their `-fill` | the colour of each kind of Snackbar: the disc of its sign, its title, its action and its bar; what it and a callout lie on, the surface with `--notice-tint` of its colour |
| `--notice-tint`, `--notice-ink` | how much of its colour the fill of a Snackbar holds; the sign inside its coloured disc |
| `--series-1`, `--series-2` | the first and the second series of a chart |
| `--seq-fill-1` to `--seq-fill-4` | the fill of a day of the History calendar: the surface with a share of `--accent` that rises with the number of matches |
| `--ink-on-light-fill`, `--ink-on-dark-fill` | ink on a light fill; ink on a dark fill |
| `--scrim`, `--shadow-overlay` | the backdrop behind the side panel on a phone and behind a dialog, and their shadow, Radix shadow 6 |
| `--shadow-floating` | the shadow of the snackbar and a popover, Radix shadow 5 |
| `--font`, `--side-nav-width`, `--side-nav-rail-width`, `--frame-duration`, `--frame-easing` | the font, the width of the side panel open and closed, and the transition of the page frame |

## Contrast floors

- Text in a palette tone needs a contrast of 4.5:1 against what it sits on. A mark, such as a bar or a focus ring, needs 3:1, and so does the edge of a control. The last two columns of the palette table tell whether a tone meets the floor on a surface.
- `--control-edge` clears 3:1 on the surface and the page in both modes; `--soft-ink` on `--soft-fill` clears 7:1.
- `transparent`, `none` and `currentColor` are allowed in a component, because they take their colour from what is around them.

## Extending the theme

A new feature first uses an existing role. When no role fits, add one to `tokens.css`:

1. Name it by what it does, never by its colour: `--link`, not `--orange`.
2. Take its value from a palette tone. Add a tone only when no tone meets the floor of the role, each against what it sits on.
3. Give it a value in the dark block, or leave the light one on purpose. `--accent` is the same tone in both modes, because `--brown-450` clears 3:1 on both surfaces.
4. Add its row to the table of roles above, and use it in the same change. A role that no component uses is removed.
5. Measure the contrast of a new tone or role with the validator of the dataviz skill, which exports `contrast` for the WCAG ratio and `apca`. Go by APCA where the two disagree.

Add a tone between its neighbours on the same hue, so that lightness keeps rising with the number, and take the number in between: `--brown-450` sits between 400 and 500. Add its row to the palette table with its contrast on both surfaces. A second hue is a decision of its own, made only when a chart needs a colour that the palette and the blue cannot give, and validated with the validator of the dataviz skill in both modes before any chart uses it.

## Charts

The calendar on the History page is a sequential ramp in four buckets, lowest to highest: the match count of a day chooses `--seq-fill-1` to `--seq-fill-4`. Its fill is a tint of the accent and not a solid tone, so the ink of the page reads on every step in both modes, a quiet day recedes and a busy one stands out. The shares stop before 40% on white: from there the APCA value of 12px text drops under Lc 75.
