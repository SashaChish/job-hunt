import { describe, expect, it } from 'vitest';
import {
  duplicateNote,
  joinEntries,
  mergeEntries,
  refusedEntriesNote,
  replaceEntry,
  splitEntries,
} from './pillEntries';

describe('pill entries', () => {
  it('splits a text at line breaks, commas and semicolons, trims the pieces and drops the empty ones', () => {
    expect(splitEntries(' react , redux\nzustand;; vue;\n')).toEqual([
      'react',
      'redux',
      'zustand',
      'vue',
    ]);
    expect(splitEntries('  \n , ')).toEqual([]);
    expect(splitEntries('senior frontend')).toEqual(['senior frontend']);
  });

  it('adds what the list does not hold yet and names what it holds already', () => {
    expect(mergeEntries(['react'], 'react, redux\nredux, vue')).toEqual({
      entries: ['redux', 'vue'],
      duplicates: [
        { typed: 'react', existing: 'react' },
        { typed: 'redux', existing: 'redux' },
      ],
      tooLong: [],
    });
    expect(mergeEntries(['react'], '  ')).toEqual({
      entries: [],
      duplicates: [],
      tooLong: [],
    });
  });

  it('knows an entry by its spelling, so another spelling of it is not added', () => {
    expect(mergeEntries(['frontend', 'full stack'], 'Front-end, FULLSTACK, React')).toEqual({
      entries: ['React'],
      duplicates: [
        { typed: 'Front-end', existing: 'frontend' },
        { typed: 'FULLSTACK', existing: 'full stack' },
      ],
      tooLong: [],
    });
  });

  it('names what the list holds already, and which entry another spelling is of', () => {
    expect(duplicateNote([{ typed: 'react', existing: 'react' }])).toBe(
      'react is already in the list.',
    );
    expect(
      duplicateNote([
        { typed: 'react', existing: 'react' },
        { typed: 'redux', existing: 'redux' },
      ]),
    ).toBe('react and redux are already in the list.');
    expect(duplicateNote([{ typed: 'front-end', existing: 'frontend' }])).toBe(
      'front-end is another spelling of frontend, which is already in the list.',
    );
    expect(duplicateNote([])).toBe('');
  });

  it('keeps the valid entries of a text and names the ones that are too long', () => {
    const long = 'x'.repeat(101);
    expect(mergeEntries(['react'], `redux, ${long}, vue`, 100)).toEqual({
      entries: ['redux', 'vue'],
      duplicates: [],
      tooLong: [long],
    });
    expect(mergeEntries(['react'], 'redux, ' + 'x'.repeat(100), 100).tooLong).toEqual([]);
  });

  it('takes an entry of any length when there is no maximum', () => {
    expect(mergeEntries([], 'x'.repeat(101)).tooLong).toEqual([]);
  });

  it('splits an edited entry at commas into entries in its place', () => {
    expect(replaceEntry(['a', 'b', 'c'], 1, 'b1, b2').entries).toEqual(['a', 'b1', 'b2', 'c']);
    expect(replaceEntry(['a', 'b', 'c'], 1, 'B').entries).toEqual(['a', 'B', 'c']);
  });

  it('removes an entry edited to nothing', () => {
    expect(replaceEntry(['a', 'b', 'c'], 1, '  ').entries).toEqual(['a', 'c']);
  });

  it('leaves an entry as it was when its edit holds nothing new or is too long', () => {
    expect(replaceEntry(['a', 'b'], 1, 'a')).toEqual({
      entries: ['a', 'b'],
      duplicates: [{ typed: 'a', existing: 'a' }],
      tooLong: [],
    });
    expect(replaceEntry(['a', 'b'], 1, 'xxx', 2)).toEqual({
      entries: ['a', 'b'],
      duplicates: [],
      tooLong: ['xxx'],
    });
  });

  it('names the entries that were refused, a long one by its start', () => {
    const long = 'x'.repeat(30);
    expect(refusedEntriesNote([], [long], 25)).toBe(
      `${'x'.repeat(24)}… has more than 25 characters, so it was not added.`,
    );
    expect(refusedEntriesNote([{ typed: 'a', existing: 'a' }], ['bbb', 'ccc'], 2)).toBe(
      'a is already in the list. bbb and ccc have more than 2 characters, so they were not added.',
    );
    expect(refusedEntriesNote([], [], 2)).toBe('');
  });

  it('names one, two or more entries in a sentence', () => {
    expect(joinEntries([])).toBe('');
    expect(joinEntries(['react'])).toBe('react');
    expect(joinEntries(['react', 'redux'])).toBe('react and redux');
    expect(joinEntries(['react', 'redux', 'vue'])).toBe('react, redux and vue');
  });
});
