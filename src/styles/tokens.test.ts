import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = fileURLToPath(new URL('..', import.meta.url));
const TOKEN_FILE = join(SRC_DIR, 'styles', 'tokens.css');
/* Stylesheets are checked by stylelint (.stylelintrc.json), which reads .css files and the <style> blocks of .astro files. */
const SOURCE_FILE = /\.(?:astro|ts|tsx)$/;
/* A test may hold a colour in a fixture. */
const TEST_FILE = /\.test\.ts$/;
const STYLE_BLOCK = /<style[^>]*>[\s\S]*?<\/style>/g;
/* A style attribute in markup: style="..." or style={...}, the braces holding one level of nested ones. */
const STYLE_ATTRIBUTE = /\bstyle=(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})/g;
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

const styleAttributesOf = (source: string): Finding[] => {
  const markup = source.replace(STYLE_BLOCK, (block) => ' '.repeat(block.length));
  return [...markup.matchAll(STYLE_ATTRIBUTE)].map((attribute) => ({
    index: attribute.index ?? 0,
    value: attribute[0],
  }));
};

const colourValuesOf = ({ path, source }: SourceFile): Finding[] => {
  if (path.endsWith('.astro')) {
    return styleAttributesOf(source).flatMap((attribute) =>
      findMatches(attribute.value, [HEX_COLOUR, COLOUR_FUNCTION]).map(({ index, value }) => ({
        index: index + attribute.index,
        value,
      })),
    );
  }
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
  it('finds a colour in a style attribute of an astro file, and not in a link or a style block', () => {
    const file = {
      path: join(SRC_DIR, 'a.astro'),
      source:
        '<a href="#abc">Report</a>\n<span style="color: #ffffff" />\n<i style={`background:rgb(0 0 0)`} />\n<style>\n  .a {\n    color: #000000;\n  }\n</style>\n',
    };

    expect(colourValuesOf(file).map((found) => toLine(file, found))).toEqual([
      'a.astro:2: #ffffff',
      'a.astro:3: rgb(',
    ]);
  });

  it('accepts a style attribute that sets a custom property only', () => {
    const file = {
      path: join(SRC_DIR, 'a.astro'),
      source: '<span style={`--share:${value / maximum}`} />\n',
    };

    expect(colourValuesOf(file)).toEqual([]);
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
      path: join(SRC_DIR, 'a.tsx'),
      source: "const style = { color: 'var(--ink-on-fiil)', background: 'var(--page)' };\n",
    };

    expect(undefinedRolesOf(file, new Set(['--page']))).toEqual([
      'a.tsx:1: var(--ink-on-fiil) is declared neither in tokens.css nor in this file',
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
