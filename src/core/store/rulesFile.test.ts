import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeScriptConfig } from '@/core/schemas/dayFixture';
import { RULE_SECTIONS, type RuleSection, type SectionId } from '@/core/schemas/ruleSections';
import { readRulesFile, valueAt, withValueAt, writeRuleSection } from './rulesFile';

const section = (id: SectionId): RuleSection => {
  const found = RULE_SECTIONS.find(({ id: sectionId }) => sectionId === id);
  if (!found) throw new Error(`There is no section ${id}.`);
  return found;
};

describe('rules file', () => {
  let folder: string;
  let file: string;

  const writeConfig = (config: unknown): void => {
    writeFileSync(file, JSON.stringify(config));
  };

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'rules-'));
    file = join(folder, 'settings', 'config.json');
    mkdirSync(join(folder, 'settings'));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('reports a missing file and has no sections to show', () => {
    expect(readRulesFile(file)).toEqual({ sections: [], problem: 'settings/config.json does not exist.' });
  });

  it('reports a damaged file and refuses to overwrite it', () => {
    writeFileSync(file, '{not json');

    const { problem } = readRulesFile(file);
    expect(problem).toContain('not in the expected shape');
    expect(() => writeRuleSection(section('salary'), { salary_min_monthly: 15000, mid_level_without_salary: true }, file)).toThrow('not in the expected shape');
    expect(readFileSync(file, 'utf8')).toBe('{not json');
    expect(readdirSync(join(folder, 'settings'))).toEqual(['config.json']);
  });

  it('reports a file whose top level is not an object', () => {
    writeConfig(['nofluffjobs']);

    expect(readRulesFile(file).problem).toContain('the top level is not an object');
  });

  it('reads every section of a complete file without a problem', () => {
    writeConfig(makeScriptConfig());

    const { sections, problem } = readRulesFile(file);
    expect(problem).toBeNull();
    expect(sections.map(({ id }) => id)).toEqual(['boards', 'search-terms', 'location', 'salary', 'seniority', 'language', 'cv-match', 'freshness']);
    expect(sections.map(({ problem: sectionProblem }) => sectionProblem)).toEqual([null, null, null, null, null, null, null, null]);
    expect(sections.find(({ id }) => id === 'salary')?.values).toEqual({ salary_min_monthly: 14000, mid_level_without_salary: true });
    expect(sections.find(({ id }) => id === 'search-terms')?.values).toMatchObject({ 'nofluffjobs.categories': ['frontend'], 'solidjobs.category': 'Developer' });
  });

  it('names the key of a section that is not in the expected shape and keeps the others readable', () => {
    writeConfig(makeScriptConfig({ salary_min_monthly: 'lots' }));

    const { sections, problem } = readRulesFile(file);
    expect(problem).toBeNull();
    const salary = sections.find(({ id }) => id === 'salary');
    expect(salary?.problem).toBe('settings/config.json: salary_min_monthly: Enter a whole number.');
    expect(salary?.values).toEqual({});
    expect(sections.filter(({ id }) => id !== 'salary').every(({ problem: sectionProblem }) => sectionProblem === null)).toBe(true);
  });

  it('shows the fallback of the script for keys the file lacks', () => {
    writeConfig(makeScriptConfig({ other_language_title_stems: undefined, reject_ads_in_polish: undefined }));

    const { sections } = readRulesFile(file);
    expect(sections.find(({ id }) => id === 'language')?.problem).toBeNull();
    expect(sections.find(({ id }) => id === 'language')?.values).toMatchObject({ other_language_title_stems: [], reject_ads_in_polish: false });
    expect(sections.find(({ id }) => id === 'boards')?.values).toEqual({ disabled_boards: [] });
  });

  it('writes the fields it is given and carries every other key through unchanged', () => {
    const config = makeScriptConfig();
    writeConfig(config);

    writeRuleSection(section('search-terms'), { 'nofluffjobs.categories': ['frontend', 'react'], 'justjoin.categories': ['javascript'] }, file);

    const written: unknown = JSON.parse(readFileSync(file, 'utf8'));
    expect(valueAt(written, ['nofluffjobs', 'categories'])).toEqual(['frontend', 'react']);
    expect(valueAt(written, ['justjoin', 'categories'])).toEqual(['javascript']);
    expect(valueAt(written, ['nofluffjobs', 'search_url'])).toBe(valueAt(config, ['nofluffjobs', 'search_url']));
    expect(valueAt(written, ['nofluffjobs', 'max_result_pages'])).toBe(5);
    expect(valueAt(written, ['solidjobs', 'category'])).toBe('Developer');
    expect(valueAt(written, ['luxoft'])).toEqual(config.luxoft);
    expect(valueAt(written, ['career_pages'])).toEqual(config.career_pages);
    expect(valueAt(written, ['min_listings_expected'])).toEqual(config.min_listings_expected);
    expect(readdirSync(join(folder, 'settings'))).toEqual(['config.json']);
  });

  it('writes every field of a section when the values hold all of them', () => {
    writeConfig(makeScriptConfig());

    writeRuleSection(section('salary'), { salary_min_monthly: 15000, mid_level_without_salary: false }, file);

    const values = readRulesFile(file).sections.find(({ id }) => id === 'salary')?.values;
    expect(values).toEqual({ salary_min_monthly: 15000, mid_level_without_salary: false });
    expect(readRulesFile(file).sections.find(({ id }) => id === 'salary')?.problem).toBeNull();
  });

  it('writes readable JSON: two-space indentation, every key on its own line, a final newline', () => {
    writeConfig(makeScriptConfig());

    writeRuleSection(section('salary'), { salary_min_monthly: 15000, mid_level_without_salary: true }, file);

    const text = readFileSync(file, 'utf8');
    expect(text.startsWith('{\n  "nofluffjobs": {\n    "search_url": "https://nofluffjobs.com/pl",\n')).toBe(true);
    expect(text.endsWith('  }\n}\n')).toBe(true);
    expect(text).toContain('"cv_skills": [\n    "HTML",\n    "CSS",\n    "React"\n  ]');
  });

  it('adds a key the file does not have yet at the end', () => {
    writeConfig(makeScriptConfig());

    writeRuleSection(section('boards'), { disabled_boards: ['Luxoft'] }, file);

    const text = readFileSync(file, 'utf8');
    expect(text).toMatch(/"skill_aliases": \{\n {4}"react\.js": "react"\n {2}\},\n {2}"disabled_boards": \[\n {4}"Luxoft"\n {2}\]\n\}\n$/);
  });

  it('writes a board block that the file lacks', () => {
    writeConfig(makeScriptConfig({ luxoft: undefined }));

    writeRuleSection(section('search-terms'), { 'luxoft.keywords': ['React'] }, file);

    const written: unknown = JSON.parse(readFileSync(file, 'utf8'));
    expect(valueAt(written, ['luxoft'])).toEqual({ keywords: ['React'] });
    expect(valueAt(written, ['nofluffjobs'])).toEqual(makeScriptConfig().nofluffjobs);
  });
});

describe('value paths', () => {
  it('reads a value at a path and returns undefined where there is none', () => {
    const object = { a: { b: 'x', y: 2 } };
    expect(valueAt(object, ['a', 'b'])).toBe('x');
    expect(valueAt(object, ['a'])).toEqual({ b: 'x', y: 2 });
    expect(valueAt(object, ['a', 'c'])).toBeUndefined();
    expect(valueAt(object, ['a', 'c', 'd'])).toBeUndefined();
    expect(valueAt(null, ['a'])).toBeUndefined();
    expect(valueAt(object, [])).toBe(object);
    expect(valueAt({ a: ['x'] }, ['a', '0'])).toBeUndefined();
  });

  it('sets a value at a path without moving the other keys or changing the original', () => {
    const object = { a: { x: 1, y: 2 }, b: 3 };
    expect(withValueAt(object, ['a', 'y'], 9)).toEqual({ a: { x: 1, y: 9 }, b: 3 });
    expect(withValueAt(object, ['a', 'z'], 5)).toEqual({ a: { x: 1, y: 2, z: 5 }, b: 3 });
    expect(withValueAt(object, ['c'], 4)).toEqual({ a: { x: 1, y: 2 }, b: 3, c: 4 });
    expect(withValueAt(object, [], 7)).toBe(7);
    expect(object).toEqual({ a: { x: 1, y: 2 }, b: 3 });
  });

  it('replaces a parent that is not an object', () => {
    expect(withValueAt({ a: 'text' }, ['a', 'b'], 1)).toEqual({ a: { b: 1 } });
    expect(withValueAt(['x'], ['a'], 1)).toEqual({ a: 1 });
  });
});
