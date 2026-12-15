import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readApplicationsFile, setApplication } from './applications';

const KEY = 'netguru|frontend react|senior';

describe('applications file', () => {
  let folder: string;
  let file: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'applications-'));
    file = join(folder, 'data', 'applications.json');
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('reads an empty set before the file exists', () => {
    expect(readApplicationsFile(file)).toEqual({ applications: {}, problem: null });
  });

  it('saves a status and a note, and keeps other entries', () => {
    setApplication({ key: 'other|role|senior', status: 'saved', note: 'kept' }, file);

    const saved = setApplication({ key: KEY, status: 'applied', note: '  sent on Monday  ' }, file);

    expect(saved).toEqual({ status: 'applied', note: 'sent on Monday', since: expect.any(String), updated: expect.any(String) });
    expect(readApplicationsFile(file).applications).toEqual({
      'other|role|senior': expect.objectContaining({ note: 'kept' }),
      [KEY]: expect.objectContaining({ status: 'applied', note: 'sent on Monday' }),
    });
  });

  it('dates the status from when it was set, not from a later note', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    try {
      setApplication({ key: KEY, status: 'applied', note: '' }, file);
      vi.setSystemTime(new Date('2026-12-13T10:00:00Z'));

      setApplication({ key: KEY, status: 'applied', note: 'call on Friday' }, file);

      expect(readApplicationsFile(file).applications[KEY]).toEqual({
        status: 'applied',
        note: 'call on Friday',
        since: '2026-12-10T10:00:00.000Z',
        updated: '2026-12-13T10:00:00.000Z',
      });
    } finally {
      vi.useRealTimers();
    }
    expect(readApplicationsFile(file).applications[KEY]?.note).toBe('call on Friday');
  });

  it('dates the status again when the status changes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    try {
      const first = setApplication({ key: KEY, status: 'applied', note: '' }, file);
      vi.setSystemTime(new Date('2026-12-12T10:00:00Z'));

      const second = setApplication({ key: KEY, status: 'interview', note: '' }, file);

      expect(second).toEqual({ status: 'interview', note: '', since: '2026-12-12T10:00:00.000Z', updated: '2026-12-12T10:00:00.000Z' });
      expect(first?.since).toBe('2026-12-10T10:00:00.000Z');
    } finally {
      vi.useRealTimers();
    }

  });

  it('dates an old entry that has no date when its note changes', () => {
    mkdirSync(join(folder, 'data'));
    writeFileSync(file, JSON.stringify({ [KEY]: { status: 'applied', note: '', updated: '2026-12-10T10:00:00.000Z' } }));

    setApplication({ key: KEY, status: 'applied', note: 'new note' }, file);

    expect(readApplicationsFile(file).applications[KEY]?.since).toBe('2026-12-10T10:00:00.000Z');
  });

  it('removes the entry when the status is cleared and the note is empty', () => {
    setApplication({ key: KEY, status: 'applied', note: '' }, file);

    expect(setApplication({ key: KEY, status: null, note: '' }, file)).toBeNull();
    expect(readApplicationsFile(file).applications).toEqual({});
  });

  it('writes readable JSON', () => {
    setApplication({ key: KEY, status: 'not-interested', note: '' }, file);

    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ [KEY]: expect.objectContaining({ status: 'not-interested' }) });
  });

  it('reports a damaged file and refuses to overwrite it', () => {
    mkdirSync(join(folder, 'data'));
    writeFileSync(file, '{not json');

    expect(readApplicationsFile(file).problem).toContain('not in the expected shape');
    expect(() => setApplication({ key: KEY, status: 'saved' }, file)).toThrow('not in the expected shape');
    expect(readFileSync(file, 'utf8')).toBe('{not json');
  });
});
