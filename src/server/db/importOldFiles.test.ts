import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeApplication, makeDay, makeRunRecord, makeScriptConfig } from '@/test/dayFixture';
import { readApplications } from './applications';
import { loadDay, loadDayHeads } from './days';
import { importOldFiles } from './importOldFiles';
import { readOldFiles } from './oldFiles';
import { readLatestRuns } from './runs';
import { readRules } from './settings';
import { emptyTables, ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from './users';

const database = ownTestDatabase();

describe('the files of the old layout', () => {
  let folder: string;

  const write = (name: string, data: unknown): void => {
    const file = join(folder, name);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify(data));
  };

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'old-'));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('are read from their places, and a missing one is undefined', () => {
    write('settings/config.json', makeScriptConfig());
    write('search-result/2026-12-15.json', makeDay());
    write('search-result/2026-12-16.json', makeDay({ date: '2026-12-16' }));
    writeFileSync(join(folder, 'search-result', '2026-12-14.pdf'), 'pdf');

    const files = readOldFiles(folder);

    expect(files.days.map(({ date }) => date)).toEqual(['2026-12-16', '2026-12-15']);
    expect(files.config).toEqual(makeScriptConfig());
    expect(files.applications).toBeUndefined();
    expect(files.runs).toBeUndefined();
    expect(files.seen).toBeUndefined();
  });
});

describe('importOldFiles', () => {
  let folder: string;
  let files: ReturnType<typeof readOldFiles>;

  const write = (name: string, data: unknown): void => {
    const file = join(folder, name);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify(data));
  };

  const counted = async (): Promise<number[]> => {
    const counts: number[] = [];
    for (const table of [
      'runs',
      'run_boards',
      'run_unread',
      'matches',
      'rejections',
      'postings',
      'reported_roles',
      'applications',
      'settings',
    ]) {
      counts.push(
        (await database.pool.query<{ n: number }>(`select count(*)::int as n from ${table}`))
          .rows[0].n,
      );
    }
    return counts;
  };

  beforeEach(async () => {
    await emptyTables(database.pool);
    folder = mkdtempSync(join(tmpdir(), 'import-'));
    write('data/applications.json', {
      'netguru|frontend react|senior': {
        status: 'applied',
        note: 'call on Friday',
        updated: '2026-12-15T10:00:00.000Z',
      },
    });
    write('settings/config.json', makeScriptConfig());
    write('state/runs.json', [
      makeRunRecord({
        started_at: '2026-12-15T13:54:10+01:00',
        ended_at: '2026-12-15T13:56:02+01:00',
      }),
      makeRunRecord({
        started_at: '2026-12-15T15:00:00+01:00',
        ended_at: '2026-12-15T15:10:00+01:00',
        pid: 5000,
      }),
    ]);
    write('state/seen.json', {
      postings: ['nfj:1'],
      identities: [
        {
          company: 'netguru',
          tokens: ['frontend', 'react'],
          levels: ['senior'],
          date: '2026-12-10',
        },
      ],
      dismissed: { 'nfj:2': 'level is Mid' },
      report: makeDay(),
    });
    write('search-result/2026-12-15.json', makeDay({ updated: '15:10' }));
    files = readOldFiles(folder);
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('brings the statuses, the rules, the run records, the memory and the day reports over in one go', async () => {
    const result = await importOldFiles(database.pool, OWNER_ID, files);

    expect(result).toEqual({
      kind: 'imported',
      counted: {
        days: 1,
        runs: 2,
        matches: 1,
        rejected: 1,
        postings: 2,
        reportedRoles: 1,
        applications: 1,
        settings: Object.keys(makeScriptConfig()).length,
      },
    });
    const { days } = await loadDayHeads(database.pool, OWNER_ID);
    expect(days.map(({ date }) => date)).toEqual(['2026-12-15']);
    expect((await loadDay(database.pool, OWNER_ID, '2026-12-15'))?.day).toMatchObject({
      matches: [makeDay().matches[0]],
      rejected: makeDay().rejected,
      updated: '15:10',
    });
    expect((await readApplications(database.pool, OWNER_ID)).applications).toEqual({
      'netguru|frontend react|senior': makeApplication({
        status: 'applied',
        note: 'call on Friday',
        since: undefined,
        updated: '2026-12-15T10:00:00.000Z',
      }),
    });
    expect(
      (await readRules(database.pool, OWNER_ID)).sections.find(({ id }) => id === 'salary')?.values,
    ).toEqual({ salary_min_monthly: 14000, mid_level_without_salary: true });
    expect(await counted()).toEqual([
      3,
      1,
      1,
      1,
      1,
      2,
      1,
      1,
      Object.keys(makeScriptConfig()).length,
    ]);
  });

  it('leaves the imported records out of the Run tab, and marks them and the day reports as brought in', async () => {
    await importOldFiles(database.pool, OWNER_ID, files);

    expect((await readLatestRuns(database.pool, OWNER_ID, 5)).runs).toEqual([]);
    expect((await database.pool.query('select kind, outcome from runs order by id')).rows).toEqual([
      { kind: 'import', outcome: 'ok' },
      { kind: 'import', outcome: 'ok' },
      { kind: 'import', outcome: 'ok' },
    ]);
  });

  it('times a day report by the runs of its day, or by the hour it was last updated', async () => {
    await importOldFiles(database.pool, OWNER_ID, files);
    write('search-result/2026-12-16.json', makeDay({ date: '2026-12-16', updated: '09:30' }));
    const { rows: first } = await database.pool.query(
      "select extract(epoch from ended_at - started_at)::int as seconds from runs where day = date '2026-12-15' and detail like 'imported%'",
    );

    await emptyTables(database.pool);
    write('state/runs.json', []);
    await importOldFiles(database.pool, OWNER_ID, readOldFiles(folder));
    const { rows } = await database.pool.query(
      "select extract(epoch from ended_at - started_at)::int as seconds from runs where day = date '2026-12-16'",
    );

    expect(first).toEqual([{ seconds: 4550 }]);
    expect(rows).toEqual([{ seconds: 0 }]);
  });

  it('refuses when the tables hold rows already, and writes nothing', async () => {
    await database.pool.query(
      'insert into applications (user_id, role_key, status, note, since, updated) values ($1, $2, $3, $4, now(), now())',
      [OWNER_ID, 'other|role|senior', 'saved', ''],
    );
    await importOldFiles(database.pool, OWNER_ID, files);

    const result = await importOldFiles(database.pool, OWNER_ID, files);

    expect(result).toEqual({ kind: 'refused' });
    expect(await counted()).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 0]);
  });

  it('writes nothing when a file is damaged', async () => {
    write('search-result/2026-12-16.json', { date: '2026-12-16', matches: 'none' });

    await expect(importOldFiles(database.pool, OWNER_ID, readOldFiles(folder))).rejects.toThrow(
      '2026-12-16.json is not in the expected shape',
    );
    expect(await counted()).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});
