import { describe, expect, it } from 'vitest';
import { boardOf } from '@/core/schemas/boards';
import { valueAt } from '@/server/db/settings';
import { makeScriptConfig } from '@/test/dayFixture';
import { boardSummary } from './index';

const board = (key: string) => {
  const found = boardOf(key);
  if (found === undefined) throw new Error(`There is no board ${key}.`);
  return found;
};

const storedValuesOf = (key: string): Record<string, unknown> =>
  Object.fromEntries(
    board(key).fields.map(({ id }) => [id, valueAt(makeScriptConfig(), id.split('.'))]),
  );

const stored = { problem: null, startsBlank: false };

describe('boardSummary', () => {
  it('says what a run takes from the General tab for a board the owner sets nothing for', () => {
    const summaryOf = (key: string): string =>
      boardSummary(board(key), { ...stored, values: {} }, true);
    expect(summaryOf('nofluffjobs')).toBe('Role words and levels');
    expect(summaryOf('justjoin')).toBe('Role words');
    expect(summaryOf('solidjobs')).toBe('Every IT role');
    expect(summaryOf('bulldogjob')).toBe('Role words and levels');
    expect(summaryOf('pracuj')).toBe('Role words');
    expect(summaryOf('theprotocol')).toBe('Role words');
    expect(summaryOf('luxoft')).toBe('Role words');
    expect(summaryOf('onlyfrontendjobs')).toBe('Frontend feed');
  });

  it('counts the companies a career page reads', () => {
    expect(
      boardSummary(board('greenhouse'), { ...stored, values: storedValuesOf('greenhouse') }, true),
    ).toBe('Companies to read: 1');
    expect(
      boardSummary(
        board('greenhouse'),
        { ...stored, values: { 'greenhouse.companies': { a: 'A', b: 'B', c: 'C' } } },
        true,
      ),
    ).toBe('Companies to read: 3');
    expect(
      boardSummary(
        board('greenhouse'),
        { ...stored, values: { 'greenhouse.companies': {} } },
        true,
      ),
    ).toBe('Companies to read: 0');
  });

  it('starts with Off. for a board that is off', () => {
    expect(boardSummary(board('bulldogjob'), { ...stored, values: {} }, false)).toBe(
      'Off. Role words and levels',
    );
    expect(
      boardSummary(board('lever'), { ...stored, values: storedValuesOf('lever') }, false),
    ).toBe('Off. Companies to read: 1');
  });

  it('says when the stored companies cannot be read', () => {
    const unreadable = {
      values: {},
      problem: 'lever.companies: Every company needs a name.',
      startsBlank: false,
    };
    expect(boardSummary(board('lever'), unreadable, true)).toBe('Settings cannot be read');
    expect(boardSummary(board('lever'), unreadable, false)).toBe('Off. Settings cannot be read');
  });

  it('says that a career page of which nothing is stored is not set up yet', () => {
    const blank = {
      values: { 'lever.companies': {} },
      problem: null,
      startsBlank: true,
    };
    expect(boardSummary(board('lever'), blank, true)).toBe('Not set up yet');
    expect(boardSummary(board('lever'), blank, false)).toBe('Off. Not set up yet');
  });
});
