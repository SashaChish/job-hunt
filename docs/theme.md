# Theme

The dashboard takes every colour from one theme, `src/styles/tokens.css`. It holds a palette of twelve tones of one warm hue and the roles that a component styles with. The base of the pages stays grey, so that large areas stay easy on the eyes. The palette goes on small things: links, focus rings, chart bars and the day strip.

The theme covers the pages of the dashboard. The PDF report that `script/report.py` writes keeps its own colours and is not changed with the theme.

## The palette

The palette comes from a brown brand palette with 3D lettering, a pin on Pinterest: https://www.pinterest.com/pin/1121044532276257931/. Its tones were sampled from the image. They are one warm hue, from an espresso backdrop to a cream highlight. The number rises as the tone darkens.

| Tone          | Value     | Reads as                          | On white | On the dark surface |
| ------------- | --------- | --------------------------------- | -------- | ------------------- |
| `--brown-50`  | `#f9f3ee` | cream                             | 1.10     | 15.98               |
| `--brown-100` | `#f1e4dc` | cream                             | 1.24     | 14.12               |
| `--brown-200` | `#e8c0ab` | sand                              | 1.67     | 10.51               |
| `--brown-300` | `#dd9b7a` | peach                             | 2.32     | 7.57                |
| `--brown-400` | `#d67649` | apricot                           | 3.21     | 5.48                |
| `--brown-450` | `#d35b24` | ember                             | 3.97     | 4.43                |
| `--brown-500` | `#c15421` | burnt orange                      | 4.61     | 3.82                |
| `--brown-600` | `#a24419` | rust                              | 6.22     | 2.83                |
| `--brown-700` | `#783415` | dark rust                         | 9.13     | 1.93                |
| `--brown-800` | `#592711` | umber                             | 12.19    | 1.44                |
| `--brown-900` | `#3f1c0d` | cocoa                             | 15.18    | 1.16                |
| `--brown-950` | `#211009` | espresso, the backdrop of the pin | 18.38    | 1.05                |

The last two columns are the WCAG contrast ratio of the tone against the surface of a card, `#ffffff` in light mode and `#191919` in dark mode.

Which tone for which job:

- A mark that has to stand out on both surfaces takes `--brown-450`. It is the only tone that clears 3:1 on both.
- Text on a light surface takes a tone from 600 up. Text on the dark surface takes a tone up to 300.
- A fill under text takes a tone up to 300 with dark ink, or from 500 up with light ink. `--brown-400` is a mark or a bar, never a fill under text: no ink reads on it by both WCAG and APCA.

## The roles

| Role                                                                                        | Used for                                                                                    | Light                                          | Dark                                           |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| `--page`                                                                                    | the background of the window                                                                | `#f9f9f9`                                      | `#0b0b0b`                                      |
| `--surface`                                                                                 | cards, panels and controls                                                                  | `#ffffff`                                      | `#191919`                                      |
| `--ink`                                                                                     | text                                                                                        | `#191919`                                      | `#efefef`                                      |
| `--ink-secondary`                                                                           | secondary text: labels, counts, table heads                                                 | `#666666`                                      | `#9c9c9c`                                      |
| `--grid`                                                                                    | chart gridlines and the lines between table rows                                            | `#e7e7e7`                                      | `#303030`                                      |
| `--axis`                                                                                    | the baseline of a chart and the border of a control                                         | `#c2c2c2`                                      | `#474747`                                      |
| `--border`                                                                                  | the edge of a card, a pill or a panel                                                       | `rgba(11, 11, 11, 0.1)`                        | `rgba(255, 255, 255, 0.1)`                     |
| `--hover-wash`                                                                              | the background of a hovered row, link or button                                             | `rgba(11, 11, 11, 0.05)`                       | `rgba(255, 255, 255, 0.07)`                    |
| `--link`                                                                                    | link text                                                                                   | `--brown-600`                                  | `--brown-300`                                  |
| `--accent`                                                                                  | the focus ring, a checked checkbox, the pill being edited                                   | `--brown-450`                                  | `--brown-450`                                  |
| `--critical`                                                                                | a failure: an error message, a failed run, a follow-up due                                  | `#dc3c3d`                                      | `#dc3c3d`                                      |
| `--warning`                                                                                 | a state that waits: a run going on or interrupted                                           | `#f18a59`                                      | `#f18a59`                                      |
| `--notice-info`, `--notice-success`, `--notice-warning`, `--notice-danger`                  | the colour of each kind of Snackbar: its sign's disc, its title, its action and its bar     | `#1b64be`, `#006c10`, `--brown-600`, `#b3261e` | `#6aabf1`, `#53c556`, `--brown-300`, `#f58a8b` |
| `--notice-info-fill` to `--notice-danger-fill`                                              | what a Snackbar lies on: the surface with `--notice-tint` of its colour                     |                                                |                                                |
| `--notice-tint`                                                                             | how much of its colour the fill of a Snackbar holds                                         | 10%                                            | 16%                                            |
| `--notice-ink`                                                                              | the sign inside the coloured disc of a Snackbar                                             | `--ink-on-dark-fill`                           | `--ink-on-light-fill`                          |
| `--series-1`                                                                                | the first series of a chart                                                                 | `--brown-450`                                  | `--brown-450`                                  |
| `--series-2`                                                                                | the second series of a chart                                                                | `#257de0`                                      | `#338ced`                                      |
| `--seq-1` to `--seq-4`                                                                      | a magnitude from low to high, as the day strip                                              | 200, 300, 500, 700                             | 600, 500, 300, 200                             |
| `--ink-on-seq-1` to `--ink-on-seq-4`                                                        | the text on that step of the ramp                                                           | light, light, dark, dark                       | dark, dark, light, light                       |
| `--ink-on-light-fill`                                                                       | ink on a light fill                                                                         | `#191919`                                      | `#0b0b0b`                                      |
| `--ink-on-dark-fill`                                                                        | ink on a dark fill                                                                          | `#ffffff`                                      | `#ffffff`                                      |
| `--scrim`                                                                                   | the backdrop behind the side panel on a phone                                               | `rgba(0, 0, 0, 0.5)`                           | `rgba(0, 0, 0, 0.5)`                           |
| `--shadow-overlay`                                                                          | the shadow of the side panel on a phone                                                     | `0 0 24px rgba(0, 0, 0, 0.35)`                 | `0 0 24px rgba(0, 0, 0, 0.35)`                 |
| `--shadow-floating`                                                                         | the shadow of the snackbar                                                                  | `0 6px 24px rgba(0, 0, 0, 0.25)`               | `0 6px 24px rgba(0, 0, 0, 0.25)`               |
| `--font`, `--side-nav-width`, `--side-nav-rail-width`, `--frame-duration`, `--frame-easing` | the font, the width of the side panel open and closed, and the transition of the page frame |                                                |                                                |

In the ramp rows, 200 stands for `--brown-200`, light for `--ink-on-light-fill` and dark for `--ink-on-dark-fill`.

## Using the theme

1. A component uses roles only: `color: var(--ink-secondary)`, or `background: var(--seq-2)` with `color: var(--ink-on-seq-2)`. It never references a palette tone such as `--brown-600`.
2. A component holds no colour of its own: no hex value, no `rgb()` or `hsl()`, no colour name. `transparent`, `none` and `currentColor` are allowed, because they take their colour from what is around them.
3. `tokens.css` is the only file with a colour value. `src/styles/tokens.test.ts` fails when it finds one anywhere else under `src`, or a role that is declared nowhere.
4. Large areas stay neutral: a page, a card, a panel, a control. A palette tone goes on small things: a link, a focus ring, a checked control, a chart bar, a cell of the day strip.
5. Text in a palette tone needs a contrast of 4.5:1 against what it sits on. A mark, such as a bar or a focus ring, needs 3:1. The last two columns of the palette table tell whether a tone meets the floor on a surface.
6. A state is never shown by colour alone. `--critical` and `--warning` always come with an icon and a label, and each kind of Snackbar has a sign of its own. Text never takes a series colour.
7. Dark mode is chosen, not flipped. Every role that differs in dark mode has its value in the dark block of `tokens.css`, picked for the dark surface. The dark block is for a screen only (`@media screen and (prefers-color-scheme: dark)`): paper always takes the light values, so a page printed from a Mac in dark mode is dark ink on white. The Day page has a print layout in `src/features/day/styles/print.css`, which holds layout and no colour.

## Extending the theme

Add a role. A new feature first uses an existing role. When no role fits, add one to `tokens.css`:

1. Name it by what it does, never by its colour: `--link`, not `--orange`.
2. Take its value from a palette tone. Add a tone only when no tone meets the floor of the role: 4.5:1 for text and 3:1 for a mark or the edge of a control, each against what it sits on.
3. Give it a value in the dark block, or leave the light one on purpose. `--accent` is the same tone in both modes, because `--brown-450` clears 3:1 on both surfaces.
4. Add its row to the table of roles above.
5. Use it in the same change. A role that no component uses is removed.

Add a tone. Put it between its neighbours on the same hue, so that lightness keeps rising with the number, and take the number in between: `--brown-450` sits between 400 and 500. Keep the hue: the palette has one warm hue, and a second one is not added. Add the row to the palette table with its contrast on both surfaces.

Add a hue family. This is a separate decision, made only when a chart needs a colour that the palette and the blue cannot give. Validate it with the validator of the dataviz skill in both modes before any chart uses it. Give it tones in the same way as the brown palette, and the same rules.

Change a neutral. The neutral roles are the values the project started with, and they are what keeps the pages easy on the eyes. Change one only on purpose, in both modes, and update its row.

## Charts

The charts follow the dataviz skill: two colours at most, `--series-1` then `--series-2`, a hover tooltip, a table view under each chart, and never two y-axes in one chart.

The pair was validated with the validator of the skill, `scripts/validate_palette.js` in its folder: `#d35b24` with `#257de0` on `#ffffff` in light mode, and `#d35b24` with `#338ced` on `#191919` in dark mode. Every check passes in both modes. A new chart colour is validated the same way before it is used.

The day strip on the History page is the one-hue ramp: the match count of a day in four buckets, lowest to highest. The ramp darkens on a light surface and lightens on a dark one, so that a quiet day recedes in both modes. It is a sequential ramp, so its lightest step may recede toward the surface: it is 1.67:1 on white. Every cell prints its count.

## Notices

The Snackbar has four kinds: info, success, warning and danger. Each keeps its basic colour, and the warning takes its orange from the palette. The fill of a kind is the surface with `--notice-tint` of its colour, so a notice follows the neutral base in both modes.

`--notice-info` and `--notice-success` are two more colours outside the palette, like the blue of the charts and the fixed status colours: a notice of that kind has to be blue and green.

## Checking a change

- Run `pnpm test:run`. The guard `src/styles/tokens.test.ts` reads every source file under `src` except test files, so a new stylesheet is covered without being registered.
- Open the changed pages in a browser, in light and in dark, at desktop and at phone width.
- For a new tone or a new role, measure the contrast against what it sits on. The validator of the dataviz skill exports `contrast` for the WCAG ratio and `apca`. Go by APCA where the two disagree.
