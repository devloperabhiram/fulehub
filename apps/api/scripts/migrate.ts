import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createDbClient } from './db-client';

async function main() {
  const client = createDbClient();
  await client.connect();
  try {
    const sqlDir = resolve(process.cwd(), 'sql');
    const files = (await readdir(sqlDir))
      .filter((name) => name.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));

    const migrationsTableExists = await client.query(
      `SELECT to_regclass('public.schema_migrations') AS table_name`,
    );
    const appliedVersions = new Set<string>();
    if (migrationsTableExists.rows[0]?.table_name) {
      const applied = await client.query<{ version: string }>('SELECT version FROM schema_migrations');
      for (const row of applied.rows) appliedVersions.add(row.version);
    }

    for (const file of files) {
      const version = file.replace(/\.sql$/, '');
      if (appliedVersions.has(version)) {
        console.log(`Migration ${version} already applied.`);
        continue;
      }
      const sql = await readFile(resolve(sqlDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [version]);
        await client.query('COMMIT');
        console.log(`Applied migration ${version}.`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
