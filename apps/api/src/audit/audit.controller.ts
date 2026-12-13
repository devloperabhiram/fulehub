import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { GlobalRoles } from '../common/global-roles.decorator';
import { GlobalRolesGuard } from '../common/global-roles.guard';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { DatabaseService } from '../database/database.service';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard, GlobalRolesGuard)
@GlobalRoles('SUPER_ADMIN', 'DEVELOPER')
export class AuditController {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  @Get()
  async list(@Query('action') action?: string, @Query('limit') limitParam?: string) {
    const parsedLimit = Number(limitParam ?? 50);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(Math.trunc(parsedLimit), 1), 200) : 50;
    const params: unknown[] = [];
    let where = '1 = 1';
    if (action?.trim()) {
      params.push(action.trim().toUpperCase());
      where = `a.action = $${params.length}`;
    }
    params.push(limit);

    const result = await this.database.query(
      `SELECT a.id, a.action, a.entity_type AS "entityType", a.entity_id AS "entityId",
              a.metadata, a.created_at AS "createdAt",
              u.email AS "actorEmail", u.full_name AS "actorName", u.platform_role AS "actorRole"
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_user_id
       WHERE ${where}
       ORDER BY a.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return result.rows;
  }
}
