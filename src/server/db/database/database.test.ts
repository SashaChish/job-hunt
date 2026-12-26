import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDatabase,
  DATABASE_UNREACHABLE_MESSAGE,
  describeUnavailableDatabase,
  inTransaction,
  type Queryable,
} from './index';
import { ownTestDatabase } from '@/test/testDatabase';
import { OWNER_ID } from '@/server/db/users';

const database = ownTestDatabase();

const MIGRATIONS_DIR = join(DASHBOARD_DIR, 'db', 'migrations');
const SETTING_KEY = 'database.test';

interface SettingsRow {
  key: string;
  value: { a: number };
}

interface PidRow {
  pid: number;
}

const backendPid = async (db: Queryable): Promise<number> => {
  const { rows } = await db.query<PidRow>('select pg_backend_pid() as pid');
  return rows[0].pid;
};

const storedSetting = async (pool: Pool): Promise<SettingsRow[]> => {
  const { rows } = await pool.query<SettingsRow>('select key, value from settings where key = $1', [
    SETTING_KEY,
  ]);
  return rows;
};

const writeSetting = (client: PoolClient): Promise<unknown> =>
  client.query('insert into settings (user_id, key, value) values ($1, $2, $3)', [
    OWNER_ID,
    SETTING_KEY,
    '{"a":1}',
  ]);

describe('the test database', () => {
  it('holds every migration and the row of the owner', async () => {
    const { rows } = await database.pool.query<{ version: string }>(
      'select version from schema_migrations',
    );

    const versions = readdirSync(MIGRATIONS_DIR).map((file) => file.split('_')[0]);
    expect(rows.map((row) => row.version)).toEqual(versions);

    const users = await database.pool.query<{ id: string }>('select id from users');
    expect(users.rows).toEqual([{ id: OWNER_ID }]);
  });
});

describe('describeUnavailableDatabase', () => {
  it('names the command that starts the database for a server that cannot be reached', () => {
    const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
      code: 'ECONNREFUSED',
    });
    const stopping = Object.assign(new Error('the database system is shutting down'), {
      code: '57P01',
    });

    expect(describeUnavailableDatabase(refused)).toBe(DATABASE_UNREACHABLE_MESSAGE);
    expect(describeUnavailableDatabase(stopping)).toBe(DATABASE_UNREACHABLE_MESSAGE);
  });

  it('names the migration for a database that is not ready', () => {
    const noTable = Object.assign(new Error('relation "runs" does not exist'), { code: '42P01' });
    const wrongPassword = Object.assign(
      new Error('password authentication failed for user "jobhunt"'),
      { code: '28P01' },
    );

    expect(describeUnavailableDatabase(noTable)).toContain('pnpm db:migrate');
    expect(describeUnavailableDatabase(wrongPassword)).toContain('pnpm db:migrate');
  });

  it('is null for an error that is not about the database', () => {
    expect(describeUnavailableDatabase(new Error('a role has no identity'))).toBeNull();
    expect(
      describeUnavailableDatabase(Object.assign(new Error('duplicate key'), { code: '23505' })),
    ).toBeNull();
    expect(describeUnavailableDatabase('ECONNREFUSED')).toBeNull();
  });
});

describe('inTransaction', () => {
  afterEach(async () => {
    await database.pool.query('delete from settings where key = $1', [SETTING_KEY]);
  });

  it('keeps what the work wrote once it is committed', async () => {
    await inTransaction(database.pool, writeSetting);

    expect(await storedSetting(database.pool)).toEqual([{ key: SETTING_KEY, value: { a: 1 } }]);
  });

  it('throws what the work threw and leaves nothing of it behind', async () => {
    await expect(
      inTransaction(database.pool, async (client) => {
        await writeSetting(client);
        await client.query('select 1 / 0');
      }),
    ).rejects.toThrow('division by zero');

    expect(await storedSetting(database.pool)).toEqual([]);
  });

  it('hands the connection back to the pool after a failed statement', async () => {
    const single = new Pool({ connectionString: database.connectionString, max: 1 });
    try {
      await expect(inTransaction(single, (client) => client.query('select 1 / 0'))).rejects.toThrow(
        'division by zero',
      );

      await expect(
        inTransaction(single, (client) => client.query('select 1')),
      ).resolves.toBeDefined();
    } finally {
      await single.end();
    }
  });

  it('closes a connection whose rollback failed and goes on with a new one', async () => {
    const single = new Pool({ connectionString: database.connectionString, max: 1 });
    const other = new Pool({ connectionString: database.connectionString, max: 1 });
    try {
      const first = await inTransaction(single, backendPid);

      await expect(
        inTransaction(single, async (client) => {
          await other.query('select pg_terminate_backend($1)', [first]);
          await client.query('select 1');
        }),
      ).rejects.toThrow();

      const second = await inTransaction(single, backendPid);
      expect(second).not.toBe(first);
    } finally {
      await single.end();
      await other.end();
    }
  });
});

describe('the pool', () => {
  it('outlives a connection that the server drops while it waits in the pool', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pool = createDatabase(database.connectionString);
    try {
      const idle = await backendPid(pool);
      await database.pool.query('select pg_terminate_backend($1)', [idle]);
      await vi.waitFor(() => {
        expect(logError).toHaveBeenCalledWith(
          expect.stringContaining('PostgreSQL dropped an idle connection'),
        );
      });

      expect(await backendPid(pool)).not.toBe(idle);
    } finally {
      logError.mockRestore();
      await pool.end();
    }
  });

  it('reads a date as its text and a bigint as a number', async () => {
    const { rows } = await database.pool.query<{ d: string; n: number }>(
      "select '2026-12-19'::date as d, 7::bigint as n",
    );

    expect(rows[0]).toEqual({ d: '2026-12-19', n: 7 });
  });
});
