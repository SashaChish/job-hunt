---
paths:
  - "src/**/*"
---

# Where a new part goes

The rule for a file that is added or moved under src/. The map of the folders is in docs/architecture.md.

## Imports

- `@/` stands for src/. Every import of another module goes through the alias and names the folder (`@/server/db/days`), never `.../days/index`.
- A relative path stays only between files that are siblings of one folder: a component and its parts, the index of a module folder and a file beside it, a test and its own module (`./index`).

## Server, core and tests

- Code only the server may run goes into src/server. Only an .astro file, a route, the middleware or src/server itself imports it; oxlint refuses it anywhere else.
- Shared code with no UI of its own that may run in the browser goes into src/core, and imports nothing from src/server, pg, node: or astro:env. src/core/requests holds every call the browser makes to src/pages/api, even one that only one page uses.
- Test helpers go into src/test, and only tests import them.

## Components

- A general control (an input, a checkbox, a select, a button, a pill, a notice, a form message) goes into src/components, never into a feature folder, even when only one page uses it so far. Before writing one, look in src/components first and reuse or extend what is there.
- A general control gets its own folder, its styles in a CSS file beside it (.claude/rules/ui.md) and props in the shape of the controls beside it.
- Any other piece of UI that does not depend on the data of one page goes into src/components. What only one page uses goes into the folder of its feature, which keeps only the parts tied to its data and builds them from the general components. Only what several pages share goes into core, components or the global stylesheet.
- Prefer small components: a screen is split into its parts.

## A feature folder

A feature folder is split by kind, and a kind has a folder only when the page has files for it. Types and constants are one file each at the root of the feature; the other kinds are folders.

- `index.ts` is the one public export of the feature, its screen. A page imports the screen from `@/features/<page>`, never from a file deeper inside.
- `components` holds the screen, which wraps itself in the layout, and the React and Astro parts only this page uses. Their props types stay in the component files.
- `hooks` holds the hooks of the page that hold state or effects.
- `utils` holds the pure functions of the page, with their tests beside them. A type that belongs to one function stays with that function.
- `types.ts` holds the interfaces, and `constants.ts` the fixed values, that several files of the feature share.
- `styles` holds the CSS files of the page.

## One folder per module

In `src/core/{utils,domain,schemas,requests,hooks}`, `src/server/{db,crawl}` and the `utils/` and `hooks/` of every feature, also one a later page adds, a module never lies directly in the folder. It is a folder named after it: its code in `index.ts` (`index.tsx` for a hook with JSX), its test beside it as `<name>.test.ts`, and anything only that module uses. A module without a test still gets its folder.

Flat on purpose: src/pages (a file name is a URL), src/components (already one folder per component), src/features/*/components (an Astro component is imported by its .astro file name, so a folder per component only adds a path segment), src/core/state (one store split into slices, index.ts is the store), src/core/constants and the types.ts and constants.ts of a feature (plain values with no tests), src/server/appDatabase.ts and http.ts (two entry files), src/test, src/styles, src/layouts and src/middleware.ts.

src/test/moduleFolders.test.ts fails on a module file directly in one of the folders above, on a module folder with no index, and on a test not named after its folder.
