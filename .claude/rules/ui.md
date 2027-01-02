---
paths:
  - "src/components/**/*"
  - "src/core/state/**/*"
  - "src/features/**/*"
  - "src/layouts/**/*"
  - "src/styles/**/*"
---

# UI

The rule of the interface of this project, beyond the global React and TypeScript rules in ~/.claude/rules/react-ts-standards.md. Read that file before the script block of an .astro file is changed. .claude/rules/placement.md says where a new part goes.

## Components and state

- In an .astro file the props type is called Props, and the component is imported as the default export with the .astro extension.
- An island receives its props as JSON from the .astro file: an id and plain data, never a Zod schema or a class instance.
- State that several pages share is one zustand store with slices, in src/core/state: a slice holds its state and the actions that change it, and a consumer reads it with a selector and changes it through an action. There is no reducer, no event type and no helper around set. The state of one component stays in useState.
- The store takes its storage as a parameter and validates with Zod what it reads back, so a test hands it a fake storage.
- A page never renders a Snackbar: it shows a notice through the store, and BaseLayout renders the one of the dashboard.
- A card with a title is Card (src/components/Card), with its count and its note, in .tsx and .astro alike. An icon is a component of src/components/Icons drawn in StrokeIcon.

## Links, forms and views

- Internal links come from ROUTES in src/core/constants/routes.ts.
- A link to a job ad or a career page is ExternalLink (src/components/ExternalLink): it opens in a new tab with rel noopener noreferrer and the ↗ mark, and only when isHttpUrl (src/core/utils/httpUrl) accepts the address, because the addresses come from the boards and Astro does not block javascript: in href. Navigation inside the dashboard stays in the tab.
- A form has one Save button and saves only when it is pressed. A control outside a form, such as a status or the switch of a board, saves on change, in its own pane and never beside a Save button.
- A view has an address of its own and is left through a link, never through a tab that switches in place.
- The actions of a page sit at the right of its head, never at the left.

## Look and colour

- Every piece of UI looks like its Radix Themes counterpart (https://www.radix-ui.com/themes/docs): a card like Card, tabs like TabNav, a notice like Callout, a table like Table, a control like its control at size 2.
- Font sizes and weights, radii, gaps, paddings and margins are tokens of the Radix scales in src/styles/tokens.css, never raw values: src/styles/radixScale.test.ts fails on any other, and a step that is missing is added there from the Radix scale. The one size beyond the scale is `--font-size-display`, six times its largest step, because the owner wants the code of the Not found page big.
- A component styles with the roles of src/styles/tokens.css only, never with a colour value: it is the only file with one, and pnpm stylelint and src/styles/tokens.test.ts fail on any other. The roles, the contrast floors and the steps to add one are in docs/theme.md.
- A state is never shown by colour alone: it also has an icon, a label or a bolder weight.
- Text never takes a series colour. The status colours --critical and --warning are fixed and never a palette tone.
- Dark mode is chosen, not flipped: every role that differs has its value in the dark block of src/styles/tokens.css. Check both modes after a visual change.
- Paper is always light: the dark block of src/styles/tokens.css is for a screen only.

## Class names

- A class in the stylesheet of a component starts with the kebab-case name of a component file in its folder, as side-nav-link. A class in the styles folder of a page starts with the page name or the name of one of its components, as search-filters.
- A state is a data attribute (data-open, data-kind, data-state), never a class such as is-open.
- A class is styled by one stylesheet only; only the classes of src/styles/global.css are restyled elsewhere, in context. global.css sits in the layers base and shared, so a rule of a component, of a page or of an Astro style block wins over it without a longer selector. src/styles/classNames.test.ts fails on a class that breaks these rules.
- The style block of an .astro file is scoped to the elements of that file, and stylelint refuses :global(): a rule there for the element of another file, such as the page frame of BaseLayout, goes in a block with is:global, as src/pages/404.astro does.

## Charts and print

- Charts are hand-written HTML and CSS inside .astro files and follow the dataviz skill: two colours at most (--series-1, then --series-2), a hover tooltip, a table view under each chart, and never two y-axes in one chart. A new chart colour passes the validator of the skill in both modes before it is used.
- The Day page has a print layout in src/features/day/styles/print.css, with layout in it and no colour value. It is the one stylesheet that restyles the classes of other components, and it hides their controls on paper, so a selector there that must beat a scoped rule of a component is longer, as body .page .match-card.
