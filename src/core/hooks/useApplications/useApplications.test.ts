import { describe, expect, it } from 'vitest';
import { makeApplication } from '@/test/dayFixture';
import { takeBack, withNote, withStatus } from './index';

const KEY = 'netguru|frontend react|senior';
const NOW = '2026-12-20T10:00:00.000Z';

describe('withStatus', () => {
  it('dates a new status now and keeps the note', () => {
    expect(
      withStatus(makeApplication({ status: 'saved', note: 'ask Anna' }), 'applied', NOW),
    ).toEqual({
      status: 'applied',
      note: 'ask Anna',
      since: NOW,
      updated: NOW,
    });
  });

  it('keeps the date of a status that does not change', () => {
    const previous = makeApplication({ status: 'applied', since: '2026-12-10T10:00:00.000Z' });

    expect(withStatus(previous, 'applied', NOW)?.since).toBe('2026-12-10T10:00:00.000Z');
  });

  it('keeps the note of a cleared status, and leaves no entry without a note', () => {
    expect(withStatus(makeApplication({ note: 'call on Friday' }), null, NOW)).toEqual({
      status: null,
      note: 'call on Friday',
      updated: NOW,
    });
    expect(withStatus(makeApplication({ note: '' }), null, NOW)).toBeNull();
    expect(withStatus(undefined, null, NOW)).toBeNull();
  });
});

describe('withNote', () => {
  it('keeps the status and its date', () => {
    const previous = makeApplication({ status: 'applied', since: '2026-12-10T10:00:00.000Z' });

    expect(withNote(previous, 'sent', NOW)).toEqual({
      status: 'applied',
      note: 'sent',
      since: '2026-12-10T10:00:00.000Z',
      updated: NOW,
    });
  });

  it('sets no status on a role without one', () => {
    expect(withNote(undefined, 'ask Anna', NOW)).toEqual({
      status: null,
      note: 'ask Anna',
      updated: NOW,
    });
    expect(withNote({ status: null, note: 'ask Anna', updated: NOW }, '', NOW)).toBeNull();
  });
});

describe('takeBack', () => {
  const previous = makeApplication({ status: 'applied' });

  it('puts back a status that a failed clear took away', () => {
    expect(takeBack({}, KEY, null, previous)).toEqual({ [KEY]: previous });
  });

  it('puts back the previous entry after a failed change', () => {
    const optimistic = makeApplication({ status: 'interview' });

    expect(takeBack({ [KEY]: optimistic }, KEY, optimistic, previous)).toEqual({ [KEY]: previous });
    expect(takeBack({ [KEY]: optimistic }, KEY, optimistic, undefined)).toEqual({});
  });

  it('leaves a newer change of the role on screen', () => {
    const newer = makeApplication({ status: 'offer' });

    expect(takeBack({ [KEY]: newer }, KEY, null, previous)).toEqual({ [KEY]: newer });
    expect(takeBack({ [KEY]: newer }, KEY, makeApplication(), previous)).toEqual({ [KEY]: newer });
  });
});
