import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = fileURLToPath(new URL('..', import.meta.url));
const GLOBAL_FILE = join(SRC_DIR, 'styles', 'global.css');
/* The print layout of the Day report restyles the controls of other components, on purpose. */
const PRINT_FILE = join(SRC_DIR, 'features', 'day', 'styles', 'print.css');
const COMMENT = /\/\*[\s\S]*?\*\//g;
const STYLE_BLOCK = /<style[^>]*>([\s\S]*?)<\/style>/g;
const AT_RULE_HEAD = /@[\w-]+[^{;]*[{;]/g;
const NESTED_PARENTHESES = /\([^()]*\)/g;
const CLASS_NAME = /\.(-?[_a-zA-Z][\w-]*)/g;
const COMPONENT_FILE = /^([A-Z]\w*)\.(?:astro|tsx)$/;

interface Sheet {
  path: string;
  css: string;
}

const listFiles = (directory: string): string[] =>
  readdirSync(directory, { recursive: true, encoding: 'utf8' }).map((entry) =>
    join(directory, entry),
  );

const toKebabCase = (name: string): string =>
  name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase();

const hasPrefix = (className: string, prefix: string): boolean =>
  className === prefix || className.startsWith(`${prefix}-`);

/** The classes of the last compound selector of every rule: the elements the rule styles. */
export const subjectClassesOf = (css: string): string[] =>
  css
    .replace(COMMENT, '')
    .replace(AT_RULE_HEAD, '')
    .split('}')
    .flatMap((rule) => (rule.includes('{') ? [rule.slice(0, rule.indexOf('{'))] : []))
    .flatMap((selectors) => selectors.split(','))
    .flatMap((selector) => {
      const flat = selector.replace(NESTED_PARENTHESES, '').replace(NESTED_PARENTHESES, '');
      const subject =
        flat
          .trim()
          .split(/[\s>+~]+/)
          .at(-1) ?? '';
      return [...subject.matchAll(CLASS_NAME)].map(([, name]) => name ?? '');
    });

const componentNamesIn = (directory: string): string[] =>
  readdirSync(directory)
    .flatMap((entry) => COMPONENT_FILE.exec(entry)?.[1] ?? [])
    .map(toKebabCase);

const prefixOwnerOf = (path: string): string[] | null => {
  const [area, folder, kind] = relative(SRC_DIR, path).split('/');
  if (area === 'components' && folder !== undefined && path.endsWith('.css')) {
    return componentNamesIn(join(SRC_DIR, area, folder));
  }
  if (area === 'features' && folder !== undefined && kind === 'styles') {
    return [folder, ...componentNamesIn(join(SRC_DIR, area, folder, 'components'))];
  }
  return null;
};

const wrongPrefixes = (
  { path, css }: Sheet,
  prefixes: readonly string[],
  globalClasses: ReadonlySet<string>,
): string[] =>
  [...new Set(subjectClassesOf(css))]
    .filter(
      (name) => !globalClasses.has(name) && !prefixes.some((prefix) => hasPrefix(name, prefix)),
    )
    .map(
      (name) =>
        `${relative(SRC_DIR, path)}: .${name} must start with ${prefixes.map((prefix) => `"${prefix}"`).join(' or ')}`,
    );

const componentSheets = (): Sheet[] =>
  listFiles(SRC_DIR)
    .filter((path) => path.endsWith('.css') && prefixOwnerOf(path) !== null)
    .map((path) => ({ path, css: readFileSync(path, 'utf8') }));

const astroSheets = (): Sheet[] =>
  listFiles(SRC_DIR)
    .filter((path) => path.endsWith('.astro'))
    .map((path) => ({
      path,
      css: [...readFileSync(path, 'utf8').matchAll(STYLE_BLOCK)].map(([, css]) => css).join('\n'),
    }));

/** A class that two files style as the subject of a rule, other than the classes of global.css. */
export const sharedClasses = (
  sheets: readonly Sheet[],
  globalClasses: ReadonlySet<string>,
): string[] => {
  const owners = new Map<string, Set<string>>();
  for (const { path, css } of sheets) {
    for (const name of subjectClassesOf(css)) {
      if (!globalClasses.has(name)) owners.set(name, (owners.get(name) ?? new Set()).add(path));
    }
  }
  return [...owners]
    .filter(([, paths]) => {
      const files = [...paths];
      const stylesheets = files.filter((path) => path.endsWith('.css'));
      return stylesheets.length > 1 || (stylesheets.length === 1 && files.length > 1);
    })
    .map(
      ([name, paths]) =>
        `.${name} is styled by ${[...paths].map((path) => basename(path)).join(' and ')}: one stylesheet owns a class`,
    );
};

describe('subjectClassesOf', () => {
  it('takes the classes of the last compound of each selector, and nothing from a pseudo-class argument', () => {
    const css =
      '/* .x */\n.a .b:hover, .c > .d-e[data-open], .f:not(.g) { color: red; }\n@media (max-width: 1px) {\n  .h { color: red; }\n}\n.i:has(.j) { color: red; }\n';

    expect(subjectClassesOf(css)).toEqual(['b', 'd-e', 'f', 'h', 'i']);
  });

  it('reads the class of a selector that continues after a state attribute', () => {
    expect(subjectClassesOf('.side-nav[data-open] .side-nav-link { color: red; }')).toEqual([
      'side-nav-link',
    ]);
  });
});

describe('wrongPrefixes', () => {
  it('names a class that does not start with one of the prefixes', () => {
    const sheet = {
      path: join(SRC_DIR, 'components', 'SideNav', 'side-nav.css'),
      css: '.side-nav-link { color: red; }\n.sidebar { color: red; }\n.side-navigation { color: red; }\n',
    };

    expect(wrongPrefixes(sheet, ['side-nav'], new Set())).toEqual([
      'components/SideNav/side-nav.css: .sidebar must start with "side-nav"',
      'components/SideNav/side-nav.css: .side-navigation must start with "side-nav"',
    ]);
  });
});

describe('sharedClasses', () => {
  it('names a class that two stylesheets style, and leaves a global class and a scoped pair alone', () => {
    const sheets = [
      { path: '/a.css', css: '.match { color: red; }\n.card { color: red; }' },
      { path: '/b.css', css: '.match { color: red; }\n.card { color: red; }' },
      { path: '/c.astro', css: '.group { color: red; }' },
      { path: '/d.astro', css: '.group { color: red; }' },
    ];

    expect(sharedClasses(sheets, new Set(['card']))).toEqual([
      '.match is styled by a.css and b.css: one stylesheet owns a class',
    ]);
  });

  it('names a class that a stylesheet and an astro style block both style', () => {
    const sheets = [
      { path: '/a.css', css: '.match { color: red; }' },
      { path: '/c.astro', css: '.match { color: red; }' },
    ];

    expect(sharedClasses(sheets, new Set())).toEqual([
      '.match is styled by a.css and c.astro: one stylesheet owns a class',
    ]);
  });
});

describe('the class names of src', () => {
  const globalClasses = new Set(subjectClassesOf(readFileSync(GLOBAL_FILE, 'utf8')));
  const sheets = componentSheets().filter(({ path }) => path !== PRINT_FILE);

  it('starts every class of a component or page stylesheet with the name of its component or page', () => {
    const wrong = sheets.flatMap((sheet) =>
      wrongPrefixes(sheet, prefixOwnerOf(sheet.path) ?? [], globalClasses),
    );

    expect(wrong).toEqual([]);
  });

  it('styles every class in one stylesheet only, apart from the classes of global.css', () => {
    expect(sharedClasses([...sheets, ...astroSheets()], globalClasses)).toEqual([]);
  });
});
