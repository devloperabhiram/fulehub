import { Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool | null;

  constructor() {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      this.logger.error('DATABASE_URL is not configured. API will boot in unconfigured-database mode until DATABASE_URL is set.');
      this.pool = null;
      return;
    }
    const requiresSsl = process.env.PGSSLMODE === 'require' || connectionString.includes('sslmode=require');
    this.pool = new Pool({
      connectionString,
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: requiresSsl ? { rejectUnauthorized: true } : undefined,
    });
    this.pool.on('error', (error) => this.logger.error('Unexpected PostgreSQL pool error', error.stack));
  }

  private requirePool(): Pool {
    if (!this.pool) {
      throw new ServiceUnavailableException('PostgreSQL DATABASE_URL is not configured on this server.');
    }
    return this.pool;
  }

  async onModuleInit(): Promise<void> {
    if (!this.pool) {
      return;
    }
    try {
      await this.query('SELECT 1');
      this.logger.log('PostgreSQL connection verified');
    } catch (error) {
      this.logger.error('PostgreSQL is not ready; API startup will continue so readiness checks can report the failure.', error instanceof Error ? error.stack : undefined);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
    }
  }

  query<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    return this.requirePool().query<T>(sql, params);
  }

  async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.requirePool().connect();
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
