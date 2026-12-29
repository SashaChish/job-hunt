import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = fileURLToPath(new URL('..', import.meta.url));
const TOKEN_FILE = join(SRC_DIR, 'styles', 'tokens.css');
const STYLE_FILE = /\.(?:css|astro)$/;
const STYLE_BLOCK = /<style[^>]*>([\s\S]*?)<\/style>/g;
const COMMENT = /\/\*[\s\S]*?\*\//g;
const DECLARATION = /([a-z-]+)\s*:\s*([^;{}]+);/g;
const PIXELS = /(?<![\w.-])-?(\d+(?:\.\d+)?)px\b/g;
const HAIRLINE_PX = 2;
const SPACING_PROPERTY =
  /^(?:gap|row-gap|column-gap|padding(?:-(?:top|right|bottom|left))?|margin(?:-(?:top|right|bottom|left))?)$/;
const TYPE_PROPERTY = /^(?:font-size|font-weight)$/;
const TYPE_KEYWORDS = new Set(['inherit', 'normal']);

interface Sheet {
  path: string;
  css: string;
}

const listSheets = (): Sheet[] =>
  readdirSync(SRC_DIR, { recursive: true, encoding: 'utf8' })
    .filter((entry) => STYLE_FILE.test(entry))
    .map((entry) => join(SRC_DIR, entry))
    .filter((path) => path !== TOKEN_FILE)
    .toSorted()
    .map((path) => {
      const source = readFileSync(path, 'utf8');
      const css = path.endsWith('.astro')
        ? [...source.matchAll(STYLE_BLOCK)].map(([, block]) => block).join('\n')
        : source;
      return { path, css };
    });

const hasPixelsOver = (value: string, limitPx: number): boolean =>
  [...value.matchAll(PIXELS)].some(([, number]) => Number(number) > limitPx);

const breaksScale = (property: string, value: string): boolean => {
  if (TYPE_PROPERTY.test(property)) return !value.startsWith('var(') && !TYPE_KEYWORDS.has(value);
  if (property === 'font') return hasPixelsOver(value, 0);
  if (property === 'border-radius' || SPACING_PROPERTY.test(property)) {
    return hasPixelsOver(value, HAIRLINE_PX);
  }
  return false;
};

export const offScaleValuesOf = ({ path, css }: Sheet): string[] =>
  [...css.replace(COMMENT, '').matchAll(DECLARATION)]
    .map(([, property = '', value = '']) => ({ property, value: value.trim() }))
    .filter(({ property, value }) => breaksScale(property, value))
    .map(({ property, value }) => `${relative(SRC_DIR, path)}: ${property}: ${value}`);

describe('offScaleValuesOf', () => {
  it('names a font size or weight that is no token, and a radius, gap or margin in pixels', () => {
    const sheet = {
      path: join(SRC_DIR, 'a.css'),
      css: '.a {\n  font: 15px/1.5 system-ui;\n  font-size: 13px;\n  font-weight: 600;\n  gap: 6px 12px;\n  margin-top: -3px;\n  border-radius: 8px;\n}\n',
    };

    expect(offScaleValuesOf(sheet)).toEqual([
      'a.css: font: 15px/1.5 system-ui',
      'a.css: font-size: 13px',
      'a.css: font-weight: 600',
      'a.css: gap: 6px 12px',
      'a.css: margin-top: -3px',
      'a.css: border-radius: 8px',
    ]);
  });

  it('accepts the tokens, a hairline, a keyword, a percentage and a layout size', () => {
    const sheet = {
      path: join(SRC_DIR, 'a.astro'),
      css: '/* gap: 6px; */\n.a {\n  font: var(--font-size-5) / 1.5 var(--font);\n  font-size: var(--font-size-3);\n  line-height: 1.4;\n  font-weight: var(--font-weight-bold);\n  gap: 2px var(--space-3);\n  margin: calc(-1 * var(--space-2)) auto 0;\n  padding: 0 1px;\n  border-radius: 50%;\n  width: 288px;\n}\n@media (max-width: 600px) {\n  .a {\n    padding: var(--space-1);\n  }\n}\n',
    };

    expect(offScaleValuesOf(sheet)).toEqual([]);
  });
});

describe('the sizes of src', () => {
  it('takes every font size and weight, radius, gap, padding and margin from the tokens', () => {
    expect(listSheets().flatMap(offScaleValuesOf)).toEqual([]);
  });
});
