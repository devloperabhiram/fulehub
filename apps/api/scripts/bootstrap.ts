import 'dotenv/config';
import * as argon2 from 'argon2';
import { Client } from 'pg';
import { createDbClient } from './db-client';

async function createPlatformUser(client: Client, email: string | undefined, fullName: string, password: string | undefined, role: 'SUPER_ADMIN' | 'DEVELOPER') {
  if (!email || !password) {
    console.log(`${role} bootstrap skipped: email or password environment variable is missing.`);
    return;
  }
  if (password.length < 16) throw new Error(`${role} bootstrap password must be at least 16 characters.`);
  const existing = await client.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL', [email]);
  if (existing.rowCount) {
    console.log(`${role} account already exists: ${email}`);
    return;
  }
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await client.query(
    `INSERT INTO users (email, full_name, password_hash, platform_role, must_change_password)
     VALUES (LOWER($1), $2, $3, $4, FALSE)`,
    [email, fullName, passwordHash, role],
  );
  console.log(`Created ${role} account: ${email}`);
}

async function main() {
  const client = createDbClient();
  await client.connect();
  try {
    await client.query('BEGIN');
    await createPlatformUser(client, process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL, process.env.BOOTSTRAP_SUPER_ADMIN_NAME ?? 'Platform Super Admin', process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD, 'SUPER_ADMIN');
    await createPlatformUser(client, process.env.BOOTSTRAP_DEVELOPER_EMAIL, process.env.BOOTSTRAP_DEVELOPER_NAME ?? 'Platform Developer', process.env.BOOTSTRAP_DEVELOPER_PASSWORD, 'DEVELOPER');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
