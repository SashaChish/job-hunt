import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import { afterEach, describe, expect, it } from 'vitest';
import { inTransaction, type Queryable } from './database';
import { ownTestDatabase } from './testDatabase';
import { OWNER_ID } from './users';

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
  const { rows } = await pool.query<SettingsRow>('select key, value from settings where key = $1', [SETTING_KEY]);
  return rows;
};

const writeSetting = (client: PoolClient): Promise<unknown> =>
  client.query('insert into settings (user_id, key, value) values ($1, $2, $3)', [OWNER_ID, SETTING_KEY, '{"a":1}']);

describe('the test database', () => {
  it('holds every migration and the row of the owner', async () => {
    const { rows } = await database.pool.query<{ version: string }>('select version from schema_migrations');

    const versions = readdirSync(MIGRATIONS_DIR).map((file) => file.split('_')[0]);
    expect(rows.map((row) => row.version)).toEqual(versions);

    const users = await database.pool.query<{ id: string }>('select id from users');
    expect(users.rows).toEqual([{ id: OWNER_ID }]);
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
      await expect(inTransaction(single, (client) => client.query('select 1 / 0'))).rejects.toThrow('division by zero');

      await expect(inTransaction(single, (client) => client.query('select 1'))).resolves.toBeDefined();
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
