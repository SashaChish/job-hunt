import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = fileURLToPath(new URL('..', import.meta.url));
const TOKEN_FILE = join(SRC_DIR, 'styles', 'tokens.css');
const SOURCE_FILE = /\.(?:astro|css|ts|tsx)$/;
/* A test may hold a colour in a fixture. */
const TEST_FILE = /\.test\.ts$/;
const STYLE_BLOCK = /<style[^>]*>([\s\S]*?)<\/style>/g;
const HEX_COLOUR = /(#[\da-f]{3,8})\b/gi;
const COLOUR_FUNCTION = /\b((?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\()/gi;
/* In a script a colour sits in a string, after a quote or after the colon of a style property. */
const SCRIPT_COLOUR_FUNCTION = /(?:['"`]|:)\s*((?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\()/gi;
const ROLE_USE = /var\(\s*(--[\w-]+)/g;
const ROLE_DECLARATION = /(--[\w-]+)\s*:/g;

interface SourceFile {
  path: string;
  source: string;
}

interface Finding {
  index: number;
  value: string;
}

const lineOf = (source: string, index: number): number => source.slice(0, index).split('\n').length;

const toFinding = (match: RegExpMatchArray): Finding => {
  const value = match[1] ?? match[0];
  return { index: (match.index ?? 0) + match[0].lastIndexOf(value), value };
};

const toLine = (file: SourceFile, { index, value }: Finding): string =>
  `${relative(SRC_DIR, file.path)}:${lineOf(file.source, index)}: ${value}`;

const listSourceFiles = (): SourceFile[] =>
  readdirSync(SRC_DIR, { recursive: true, encoding: 'utf8' })
    .filter((entry) => SOURCE_FILE.test(entry) && !TEST_FILE.test(entry))
    .map((entry) => ({
      path: join(SRC_DIR, entry),
      source: readFileSync(join(SRC_DIR, entry), 'utf8'),
    }))
    .toSorted((first, second) => first.path.localeCompare(second.path));

const findMatches = (text: string, patterns: readonly RegExp[]): Finding[] =>
  patterns
    .flatMap((pattern) => [...text.matchAll(pattern)].map(toFinding))
    .toSorted((first, second) => first.index - second.index);

const styleBlocksOf = (source: string): Finding[] =>
  [...source.matchAll(STYLE_BLOCK)].map((block) => {
    const css = block[1] ?? '';
    return { index: (block.index ?? 0) + block[0].indexOf(css), value: css };
  });

const colourValuesOf = ({ path, source }: SourceFile): Finding[] => {
  if (path.endsWith('.astro')) {
    return styleBlocksOf(source).flatMap((block) =>
      findMatches(block.value, [HEX_COLOUR, COLOUR_FUNCTION]).map(({ index, value }) => ({
        index: index + block.index,
        value,
      })),
    );
  }
  if (path.endsWith('.css')) return findMatches(source, [HEX_COLOUR, COLOUR_FUNCTION]);
  return findMatches(source, [HEX_COLOUR, SCRIPT_COLOUR_FUNCTION]);
};

const declaredRoles = (): Set<string> =>
  new Set(
    [...readFileSync(TOKEN_FILE, 'utf8').matchAll(ROLE_DECLARATION)].map(([, name]) => name ?? ''),
  );

const undefinedRolesOf = (file: SourceFile, declared: ReadonlySet<string>): string[] => {
  const declaredHere = new Set(
    [...file.source.matchAll(ROLE_DECLARATION)].map(([, name]) => name ?? ''),
  );
  return [...file.source.matchAll(ROLE_USE)]
    .filter(([, name]) => !declared.has(name ?? '') && !declaredHere.has(name ?? ''))
    .map((match) => {
      const found = toFinding(match);
      return `${toLine(file, { ...found, value: `var(${found.value})` })} is declared neither in tokens.css nor in this file`;
    });
};

describe('colourValuesOf', () => {
  it('finds a hex colour and a colour function in a stylesheet, each with its line', () => {
    const file = {
      path: join(SRC_DIR, 'a.css'),
      source: '.a {\n  color: #fff;\n  box-shadow: 0 0 0 rgb(0 0 0);\n}\n',
    };

    expect(colourValuesOf(file).map((found) => toLine(file, found))).toEqual([
      'a.css:2: #fff',
      'a.css:3: rgb(',
    ]);
  });

  it('looks only inside the style block of an astro file', () => {
    const file = {
      path: join(SRC_DIR, 'a.astro'),
      source: '<a href="#abc">Report</a>\n<style>\n  .a {\n    color: #ffffff;\n  }\n</style>\n',
    };

    expect(colourValuesOf(file).map((found) => toLine(file, found))).toEqual([
      'a.astro:4: #ffffff',
    ]);
  });

  it('finds a colour in the strings of a script, and not in a call of a function named color', () => {
    const file = {
      path: join(SRC_DIR, 'a.tsx'),
      source:
        "const tone = color(role);\nconst iconProps = { stroke: 'currentColor', fill: '#257de0' };\nconst shade = `rgba(${red}, 0.5)`;\n",
    };

    expect(colourValuesOf(file).map((found) => toLine(file, found))).toEqual([
      'a.tsx:2: #257de0',
      'a.tsx:3: rgba(',
    ]);
  });
});

describe('undefinedRolesOf', () => {
  it('names a role that neither tokens.css nor the file declares', () => {
    const file = {
      path: join(SRC_DIR, 'a.css'),
      source: '.a {\n  color: var(--ink-on-fiil);\n  background: var(--page);\n}\n',
    };

    expect(undefinedRolesOf(file, new Set(['--page']))).toEqual([
      'a.css:2: var(--ink-on-fiil) is declared neither in tokens.css nor in this file',
    ]);
  });

  it('accepts a local property that the file declares', () => {
    const file = {
      path: join(SRC_DIR, 'a.astro'),
      source:
        '<span style={`--share:${share}`} />\n<style>\n  .a {\n    height: calc(var(--share) * 1px);\n  }\n</style>\n',
    };

    expect(undefinedRolesOf(file, new Set())).toEqual([]);
  });
});

describe('the theme of src', () => {
  it('holds every colour value in tokens.css', () => {
    const colourValues = listSourceFiles()
      .filter(({ path }) => path !== TOKEN_FILE)
      .flatMap((file) => colourValuesOf(file).map((found) => toLine(file, found)));

    expect(colourValues).toEqual([]);
  });

  it('declares every role that a source file uses', () => {
    const declared = declaredRoles();
    const undefinedRoles = listSourceFiles().flatMap((file) => undefinedRolesOf(file, declared));

    expect(undefinedRoles).toEqual([]);
  });
});
