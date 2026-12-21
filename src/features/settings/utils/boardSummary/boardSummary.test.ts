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

const stored = { problem: null };

describe('boardSummary', () => {
  it('names what each field of the board holds', () => {
    expect(
      boardSummary(
        board('nofluffjobs'),
        { ...stored, values: storedValuesOf('nofluffjobs') },
        true,
      ),
    ).toBe('Categories: frontend');
    expect(
      boardSummary(board('solidjobs'), { ...stored, values: storedValuesOf('solidjobs') }, true),
    ).toBe('Category: Developer');
    expect(
      boardSummary(board('bulldogjob'), { ...stored, values: storedValuesOf('bulldogjob') }, true),
    ).toBe('Levels: senior, lead');
  });

  it('counts the entries a long list does not show', () => {
    const keywords = ['senior frontend', 'frontend developer', 'react developer', 'react'];
    const summaryOf = (entries: readonly string[]) =>
      boardSummary(board('pracuj'), { ...stored, values: { 'pracuj.keywords': entries } }, true);
    expect(summaryOf(keywords)).toBe('Keywords: senior frontend, frontend developer +2');
    expect(summaryOf(keywords.slice(0, 3))).toBe(
      'Keywords: senior frontend, frontend developer +1',
    );
    expect(summaryOf(keywords.slice(0, 2))).toBe('Keywords: senior frontend, frontend developer');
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

  it('says when there is nothing to set', () => {
    expect(boardSummary(board('onlyfrontendjobs'), { ...stored, values: {} }, true)).toBe(
      'Nothing to set',
    );
  });

  it('starts with Off. for a board that is off', () => {
    expect(
      boardSummary(
        board('nofluffjobs'),
        { ...stored, values: storedValuesOf('nofluffjobs') },
        false,
      ),
    ).toBe('Off. Categories: frontend');
    expect(boardSummary(board('onlyfrontendjobs'), { ...stored, values: {} }, false)).toBe(
      'Off. Nothing to set',
    );
  });

  it('says when the stored settings cannot be read', () => {
    const unreadable = {
      values: {},
      problem: 'nofluffjobs.categories: This setting is not a list.',
    };
    expect(boardSummary(board('nofluffjobs'), unreadable, true)).toBe('Settings cannot be read');
    expect(boardSummary(board('nofluffjobs'), unreadable, false)).toBe(
      'Off. Settings cannot be read',
    );
  });
});
