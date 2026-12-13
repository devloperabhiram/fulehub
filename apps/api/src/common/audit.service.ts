import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { DatabaseService } from '../database/database.service';
import { RequestUser } from './types';

@Injectable()
export class AuditService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async record(
    actor: RequestUser | null,
    action: string,
    entityType: string,
    entityId: string | null,
    metadata: Record<string, unknown> = {},
    request?: Request,
    approvalReference?: string,
  ): Promise<void> {
    const metadataJson = JSON.stringify(metadata);
    const ip = request?.ip ?? null;
    const ua = request?.headers['user-agent'] ?? null;

    try {
      const prev = await this.database.query<{ entry_hash: string | null }>(
        'SELECT entry_hash FROM audit_logs ORDER BY created_at DESC LIMIT 1',
      );
      const prevHash = prev.rows[0]?.entry_hash ?? 'GENESIS';
      const payload = `${prevHash}|${actor?.id ?? 'SYSTEM'}|${action}|${entityType}|${entityId ?? ''}|${metadataJson}`;
      const entryHash = createHash('sha256').update(payload).digest('hex');

      await this.database.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata, ip_address, user_agent, prev_hash, entry_hash, approval_reference)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10)`,
        [actor?.id ?? null, action, entityType, entityId, metadataJson, ip, ua, prevHash, entryHash, approvalReference ?? null],
      );
    } catch {
      await this.database.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata, ip_address, user_agent)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
        [actor?.id ?? null, action, entityType, entityId, metadataJson, ip, ua],
      );
    }
  }
}
