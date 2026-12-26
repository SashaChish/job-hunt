import { describe, expect, it } from 'vitest';
import { duplicateNote, joinEntries, mergeEntries, splitEntries } from './pillEntries';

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
      isTooLong: false,
    });
    expect(mergeEntries(['react'], '  ')).toEqual({
      entries: [],
      duplicates: [],
      isTooLong: false,
    });
  });

  it('knows an entry by its spelling, so another spelling of it is not added', () => {
    expect(mergeEntries(['frontend', 'full stack'], 'Front-end, FULLSTACK, React')).toEqual({
      entries: ['React'],
      duplicates: [
        { typed: 'Front-end', existing: 'frontend' },
        { typed: 'FULLSTACK', existing: 'full stack' },
      ],
      isTooLong: false,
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

  it('adds nothing when an entry is too long, so the text stays to be corrected', () => {
    expect(mergeEntries(['react'], 'redux, ' + 'x'.repeat(101), 100)).toEqual({
      entries: [],
      duplicates: [],
      isTooLong: true,
    });
    expect(mergeEntries(['react'], 'redux, ' + 'x'.repeat(100), 100)).toEqual({
      entries: ['redux', 'x'.repeat(100)],
      duplicates: [],
      isTooLong: false,
    });
  });

  it('takes an entry of any length when there is no maximum', () => {
    expect(mergeEntries([], 'x'.repeat(101)).isTooLong).toBe(false);
  });

  it('names one, two or more entries in a sentence', () => {
    expect(joinEntries([])).toBe('');
    expect(joinEntries(['react'])).toBe('react');
    expect(joinEntries(['react', 'redux'])).toBe('react and redux');
    expect(joinEntries(['react', 'redux', 'vue'])).toBe('react, redux and vue');
  });
});
