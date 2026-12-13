import { Client } from 'pg';

export function createDbClient(): Client {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is required.');
  }

  const afterScheme = connectionString.includes('://')
    ? connectionString.slice(connectionString.indexOf('://') + 3)
    : connectionString;
  const authority = afterScheme.split('/')[0] ?? '';
  const atCount = (authority.match(/@/g) ?? []).length;
  if (atCount > 1) {
    throw new Error(
      'Invalid DATABASE_URL: multiple "@" characters found before the host. URL-encode "@" inside your database password as "%40".',
    );
  }

  let hostname = '';
  try {
    hostname = new URL(connectionString).hostname;
  } catch {
    throw new Error(
      'Invalid DATABASE_URL format. Expected postgresql://user:password@host:5432/dbname (use single quotes in PowerShell).',
    );
  }

  if (!hostname || hostname === 'base') {
    throw new Error(
      `Invalid DATABASE_URL host "${hostname}". In PowerShell, clear any stale variable with "Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue" or check that your cloud URL does not contain unencoded "@" or placeholders.`,
    );
  }

  return new Client({
    connectionString,
    ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined,
  });
}
