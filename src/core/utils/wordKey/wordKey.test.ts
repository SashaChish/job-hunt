import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolvePythonPath } from '@/server/crawl/commands';
import { uniqueSpellings, wordKey } from './index';

const SCRIPT_DIR = join(DASHBOARD_DIR, 'script');
const PYTHON_TIMEOUT_MS = 10000;

const WORDS = [
  'frontend',
  'Front-end',
  'front end',
  'front_end',
  'FrontEnd',
  'FRONT END',
  'Full Stack',
  'FullStack',
  'full-stack',
  'Node.js',
  'NodeJS',
  'Node JS',
  'CI/CD',
  'CICD',
  'A/B Testing',
  'C++',
  'C#',
  '.NET',
  'Kraków',
  'KRAKÓW',
  'Łódź',
  'młodszy',
  'włoski',
  'straße',
  'Ærø',
  'Ǿrsted',
  'ǽ ǣ',
  'İstanbul',
  'i18n',
  'Senior Software Engineer in Test',
  '  spaced   out  ',
  'React, Native',
  '½',
  '',
  '...',
  '🚀',
];

/** The keys the script gives the same words, read from its own module. */
const keysFromScript = (): string[] =>
  JSON.parse(
    execFileSync(
      resolvePythonPath(),
      [
        '-B',
        '-c',
        'import json, sys\nimport vocab\nprint(json.dumps([vocab.spell_key(word) for word in json.load(sys.stdin)]))',
      ],
      {
        cwd: SCRIPT_DIR,
        encoding: 'utf8',
        input: JSON.stringify(WORDS),
        timeout: PYTHON_TIMEOUT_MS,
      },
    ).trim(),
  );

describe('wordKey', () => {
  it('reads a word without case, accents or whatever separates its letters', () => {
    expect(wordKey('Front-end')).toBe('frontend');
    expect(wordKey('front end')).toBe('frontend');
    expect(wordKey('FrontEnd')).toBe('frontend');
    expect(wordKey('Node.js')).toBe('nodejs');
    expect(wordKey('Kraków')).toBe('krakow');
    expect(wordKey('Łódź')).toBe('lodz');
    expect(wordKey('')).toBe('');
  });

  it('keeps the + and the # a name ends with', () => {
    expect(wordKey('C++')).toBe('c++');
    expect(wordKey('C#')).toBe('c#');
    expect(wordKey('C')).toBe('c');
    expect(wordKey('A/B Testing')).toBe('abtesting');
  });

  it('names a word as the script names it', () => {
    expect(WORDS.map(wordKey)).toEqual(keysFromScript());
  });

  it('keeps one entry of several that are spelled the same, the first', () => {
    expect(
      uniqueSpellings(['frontend', 'Front-end', 'react', 'front end', 'React', '...']),
    ).toEqual(['frontend', 'react', '...']);
    expect(uniqueSpellings([])).toEqual([]);
  });
});
