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

- In a .astro file the props type is called Props, and the component is imported as the default export with the .astro extension. The screen is the one exception: a page imports it from the index.ts of its feature, never from a file deeper inside.

- An island receives its props as JSON from the .astro file: an id and plain data, never a Zod schema or a class instance.
- State that several pages share is one zustand store with slices, in src/core/state: useAppStore in index.ts, built by createAppStore out of the slices, one file per slice. A slice holds its state and the actions that change it, written with set and get. A consumer reads with a selector, one value per selector, as useAppStore((state) => state.notice), and acts with an action of the store: by selector in a component, with useAppStore.getState().action() outside one. There is no reducer, no event type and no helper around set. The state of one component stays in useState.
- The store takes its storage as a parameter and validates with Zod what it reads back, so a test hands it a fake storage. It is created with the curried create<State>()(...), which needs no type assertion.
- A page shows a notice with useAppStore((state) => state.showNotice) and never renders a Snackbar: BaseLayout renders the one of the dashboard.
- SVG attributes in React are camelCase, such as strokeWidth.
- Internal links come from ROUTES in src/core/constants/routes.ts. Links to job ads open in a new tab with rel noopener noreferrer, and only when isHttpUrl (src/core/utils/httpUrl) accepts the address: the addresses come from the boards, and Astro does not block javascript: in href. Navigation inside the dashboard stays in the tab.
- A form has one Save button and saves only when it is pressed. A control outside a form, such as a status or the switch of a board, saves on change, in its own pane and never beside a Save button.
- A view has an address of its own and is left through a link, never through a tab that switches in place.
- A component styles with roles only: var(--ink-secondary), or var(--seq-fill-2) with var(--ink). src/styles/tokens.css is the only file with a colour value, and pnpm stylelint (.css and <style> blocks) and src/styles/tokens.test.ts (.ts, .tsx and style attributes in .astro) fail on any other and on a role that is declared nowhere. docs/theme.md has the palette, the contrast floors and the steps to add a role or a tone.
- Every piece of UI looks like its Radix Themes counterpart (https://www.radix-ui.com/themes/docs): a card like Card, tabs like TabNav, a notice like Callout, a table like Table, a control like its control at size 2. Its sizes come from the Radix scales in tokens.css: --space-1 to --space-9 for gaps, padding and margins, --font-weight-medium (a state, such as the current tab) or --font-weight-bold (a heading), and --radius-1 to --radius-4 or --radius-full. A font size is a token, never a px value: --font-size-5 (15px) body, --font-size-3 (13px) secondary text, a chip or a pill, --font-size-2 (12px) labels, --font-size-4 (14px) a field or a button, --font-size-1 (11px) chart labels, --font-size-6 (24px) the page title. A control is --space-6 high, and has the edge --control-edge, which darkens to --ink-secondary on hover, and --disabled-opacity when disabled. 1px and 2px stay as hairlines. src/styles/radixScale.test.ts fails on a size off the scales; a step that is missing is added to tokens.css from the Radix scale, never as a raw value.
- A class in the stylesheet of a component starts with the kebab-case name of a component file in its folder, as side-nav-link. A class in the styles folder of a page starts with the page name or the name of one of its components, as search-filters. A state is a data attribute (data-open, data-kind, data-state), never a class such as is-open.
- A class is styled by one stylesheet only; only the classes of global.css are restyled elsewhere, in context. global.css sits in the layers base and shared, so a rule of a component, of a page or of an Astro style block wins over it without a longer selector. The one exception is the print layout of the Day page. src/styles/classNames.test.ts fails on a class that breaks these rules.
- A state such as not read or follow up is shown with an icon and a label, never with colour alone. Text never takes a series colour. The status colours --critical and --warning are fixed and never a palette tone.
- Charts are hand-written HTML and CSS inside .astro files and follow the dataviz skill: two colours at most (--series-1, then --series-2), a hover tooltip, a table view under each chart, and never two y-axes in one chart. A new chart colour passes the validator of the skill in both modes before it is used.
- Dark mode is chosen, not flipped: every role that differs has its value in the dark block of tokens.css. Check both modes after a visual change.
- Paper is always light: the dark block of tokens.css is for a screen only. The Day page has a print layout in src/features/day/styles/print.css, with layout in it and no colour value. It hides the controls of other components on paper, so a selector there that must beat a scoped rule of a component is longer, as body .page .match.
