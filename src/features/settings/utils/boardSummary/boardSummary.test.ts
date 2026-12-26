import { describe, expect, it } from 'vitest';
import { boardOf } from '@/core/schemas/boards';
import { checkboxField, numberField, textField, type RuleField } from '@/core/schemas/ruleSections';
import { valueAt } from '@/server/db/settings';
import { makeScriptConfig } from '@/test/dayFixture';
import { boardSummary } from './index';

const board = (key: string) => {
  const found = boardOf(key);
  if (found === undefined) throw new Error(`There is no board ${key}.`);
  return found;
};

/** The board's values in a complete config, under the paths its fields name. */
const storedValuesOf = (key: string): Record<string, unknown> =>
  Object.fromEntries(
    board(key).fields.map(({ id }) => [id, valueAt(makeScriptConfig(), id.split('.'))]),
  );

const stored = { problem: null, startsBlank: false };

describe('boardSummary', () => {
  it('names what each field of the board holds', () => {
    expect(
      boardSummary(
        board('nofluffjobs'),
        { ...stored, values: storedValuesOf('nofluffjobs') },
        true,
      ),
    ).toBe('Search for: Frontend');
    expect(
      boardSummary(board('solidjobs'), { ...stored, values: storedValuesOf('solidjobs') }, true),
    ).toBe('Search for: Developer');
    expect(
      boardSummary(board('greenhouse'), { ...stored, values: storedValuesOf('greenhouse') }, true),
    ).toBe('Companies to read: 1');
    expect(boardSummary(board('bulldogjob'), { ...stored, values: {} }, true)).toBe('Levels only');
  });

  it('names the options of a picker as the page shows them, and a value it no longer offers as it is stored', () => {
    const justjoin = (categories: readonly string[]) =>
      boardSummary(
        board('justjoin'),
        { ...stored, values: { 'justjoin.categories': categories } },
        true,
      );
    expect(justjoin(['javascript', 'testing'])).toBe('Search for: JavaScript, Testing');
    expect(justjoin(['javascript', 'devops', 'ai', 'pm'])).toBe(
      'Search for: JavaScript, DevOps +2',
    );
    expect(justjoin(['cobol'])).toBe('Search for: cobol');
    expect(
      boardSummary(
        board('greenhouse'),
        { ...stored, values: { 'greenhouse.companies': { a: 'A', b: 'B', c: 'C' } } },
        true,
      ),
    ).toBe('Companies to read: 3');
  });

  it('counts the entries a long list does not show', () => {
    const keywords = ['senior frontend', 'frontend developer', 'react developer', 'react'];
    const summaryOf = (entries: readonly string[]) =>
      boardSummary(board('pracuj'), { ...stored, values: { 'pracuj.keywords': entries } }, true);
    expect(summaryOf(keywords)).toBe('Search for: senior frontend, frontend developer +2');
    expect(summaryOf(['React', 'Frontend', 'Front-end'])).toBe('Search for: React, Frontend');
    expect(summaryOf(keywords.slice(0, 3))).toBe(
      'Search for: senior frontend, frontend developer +1',
    );
    expect(summaryOf(keywords.slice(0, 2))).toBe('Search for: senior frontend, frontend developer');
  });

  it('joins the lines of a board with more than one field', () => {
    const two: RuleField[] = [
      numberField('onlyfrontendjobs.max', 'Pages to read'),
      checkboxField('onlyfrontendjobs.newest', 'Newest first'),
    ];
    const values = { 'onlyfrontendjobs.max': 5, 'onlyfrontendjobs.newest': true };
    expect(
      boardSummary({ ...board('onlyfrontendjobs'), fields: two }, { ...stored, values }, true),
    ).toBe('Pages to read: 5 · Newest first: On');
    expect(
      boardSummary(
        { ...board('onlyfrontendjobs'), fields: two },
        { ...stored, values: { 'onlyfrontendjobs.newest': false } },
        true,
      ),
    ).toBe('Nothing set');
  });

  it('leaves out a checkbox that is off and a number that is not one', () => {
    const fields = [
      numberField('onlyfrontendjobs.max', 'Pages to read'),
      checkboxField('onlyfrontendjobs.newest', 'Newest first'),
      textField('onlyfrontendjobs.feed', 'Feed'),
    ];
    const values = { 'onlyfrontendjobs.max': null, 'onlyfrontendjobs.feed': 'rss' };
    expect(
      boardSummary({ ...board('onlyfrontendjobs'), fields }, { ...stored, values }, true),
    ).toBe('Feed: rss');
  });

  it('says what a run reads when a board cannot be asked for anything', () => {
    expect(boardSummary(board('onlyfrontendjobs'), { ...stored, values: {} }, true)).toBe(
      'Frontend feed',
    );
    expect(
      boardSummary(
        board('greenhouse'),
        { ...stored, values: { 'greenhouse.companies': {} } },
        true,
      ),
    ).toBe('Companies to read: 0');
  });

  it('starts with Off. for a board that is off', () => {
    expect(
      boardSummary(
        board('nofluffjobs'),
        { ...stored, values: storedValuesOf('nofluffjobs') },
        false,
      ),
    ).toBe('Off. Search for: Frontend');
    expect(boardSummary(board('onlyfrontendjobs'), { ...stored, values: {} }, false)).toBe(
      'Off. Frontend feed',
    );
  });

  it('says when the stored settings cannot be read', () => {
    const unreadable = {
      values: {},
      problem: 'nofluffjobs.categories: This setting is not a list.',
      startsBlank: false,
    };
    expect(boardSummary(board('nofluffjobs'), unreadable, true)).toBe('Settings cannot be read');
    expect(boardSummary(board('nofluffjobs'), unreadable, false)).toBe(
      'Off. Settings cannot be read',
    );
  });

  it('says that a board of which nothing is stored is not set up yet', () => {
    const blank = { values: { 'greenhouse.companies': {} }, problem: null, startsBlank: true };
    expect(boardSummary(board('greenhouse'), blank, true)).toBe('Not set up yet');
    expect(boardSummary(board('greenhouse'), blank, false)).toBe('Off. Not set up yet');
  });
});
