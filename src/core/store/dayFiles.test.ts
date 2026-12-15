import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeDay } from '@/core/schemas/dayFixture';
import { isDate, loadDay, loadTrackedDays, pdfOnlyDates, readPdf } from './dayFiles';

describe('day files', () => {
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'results-'));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  const writeDay = (date: string, content: unknown): void => {
    writeFileSync(join(folder, `${date}.json`), JSON.stringify(content));
  };

  it('reads every day file, newest first', () => {
    writeDay('2026-12-14', makeDay({ date: '2026-12-14' }));
    writeDay('2026-12-15', makeDay());
    writeFileSync(join(folder, 'notes.txt'), 'ignored');

    const tracked = loadTrackedDays(folder);

    expect(tracked.map(({ date, problem }) => [date, problem])).toEqual([
      ['2026-12-15', null],
      ['2026-12-14', null],
    ]);
  });

  it('reports a file that is not in the expected shape instead of failing', () => {
    writeFileSync(join(folder, '2026-12-15.json'), JSON.stringify({ date: '2026-12-15', matches: 'none' }));

    const [tracked] = loadTrackedDays(folder);

    expect(tracked?.day).toBeNull();
    expect(tracked?.problem).toContain('not in the expected shape');
  });

  it('finds nothing in a folder that does not exist yet', () => {
    expect(loadTrackedDays(join(folder, 'missing'))).toEqual([]);
  });

  it('lists dates that have a PDF but no day file', () => {
    writeFileSync(join(folder, '2026-12-13.pdf'), 'pdf');
    writeFileSync(join(folder, '2026-12-14.pdf'), 'pdf');
    writeDay('2026-12-14', makeDay({ date: '2026-12-14' }));

    expect(pdfOnlyDates(folder)).toEqual(['2026-12-13']);
  });

  it('reads one day and nothing for a date that is not a date', () => {
    writeDay('2026-12-15', makeDay());

    expect(loadDay('2026-12-15', folder)?.date).toBe('2026-12-15');
    expect(loadDay('2026-12-16', folder)).toBeNull();
    expect(isDate('../../seen')).toBe(false);
    expect(isDate('2026-12-15')).toBe(true);
  });

  it('reads a PDF only by its date', () => {
    writeFileSync(join(folder, '2026-12-14.pdf'), '%PDF-1.7');
    mkdirSync(join(folder, 'state'));

    expect(readPdf('2026-12-14', folder)?.toString()).toBe('%PDF-1.7');
    expect(readPdf('../state/seen', folder)).toBeNull();
    expect(readPdf('2026-12-13', folder)).toBeNull();
  });
});
