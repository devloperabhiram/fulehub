import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required. Copy .env.example to .env and configure PostgreSQL.');
    }
    this.pool = new Pool({
      connectionString,
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined,
    });
    this.pool.on('error', (error) => this.logger.error('Unexpected PostgreSQL pool error', error.stack));
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.query('SELECT 1');
      this.logger.log('PostgreSQL connection verified');
    } catch (error) {
      this.logger.error('PostgreSQL is not ready; API startup will continue so readiness checks can report the failure.', error instanceof Error ? error.stack : undefined);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  query<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    return this.pool.query<T>(sql, params);
  }

  async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async check(): Promise<{ ok: boolean; latencyMs: number }> {
    const started = Date.now();
    await this.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - started };
  }
}
