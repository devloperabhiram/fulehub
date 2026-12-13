import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { RequestUser } from '../common/types';

@Injectable()
export class DashboardService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async summary(user: RequestUser) {
    if (user.platformRole === 'SUPER_ADMIN') {
      const result = await this.database.query(`
        SELECT
          (SELECT COUNT(*)::int FROM organizations WHERE deleted_at IS NULL) AS "totalOrganizations",
          (SELECT COUNT(*)::int FROM stations WHERE deleted_at IS NULL) AS "totalStations",
          (SELECT COUNT(*)::int FROM stations WHERE deleted_at IS NULL AND status = 'ACTIVE') AS "activeStations",
          (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL) AS "totalUsers",
          (SELECT COUNT(*)::int FROM users WHERE deleted_at IS NULL AND platform_role = 'ADMIN') AS "totalAdmins",
          (SELECT COUNT(*)::int FROM organizations WHERE deleted_at IS NULL AND status = 'ACTIVE') AS "activeOrganizations",
          (SELECT COUNT(*)::int FROM organizations WHERE deleted_at IS NULL AND status = 'SUSPENDED') AS "suspendedOrganizations"
      `);
      return { panel: 'SUPER_ADMIN', metrics: result.rows[0] };
    }

    if (user.platformRole === 'ADMIN') {
      if (!user.adminPermissions.includes('dashboard.read')) throw new ForbiddenException('Your Admin account does not have dashboard.read permission.');
      const result = await this.database.query(
        `SELECT COUNT(DISTINCT s.organization_id)::int AS "assignedOrganizations",
                COUNT(DISTINCT CASE WHEN s.station_id IS NULL THEN st.id ELSE s.station_id END)::int AS "accessibleStations"
         FROM admin_scopes s
         LEFT JOIN stations st ON st.organization_id = s.organization_id AND st.deleted_at IS NULL
         WHERE s.admin_user_id = $1`,
        [user.id],
      );
      return { panel: 'ADMIN', metrics: result.rows[0] };
    }

    if (!user.memberships.length) throw new ForbiddenException('This account has no active business organisation membership.');

    const result = await this.database.query(
      `SELECT COUNT(DISTINCT m.organization_id)::int AS "organizations",
              COUNT(DISTINCT s.id)::int AS "stations",
              COUNT(DISTINCT staff.user_id)::int AS "staffMembers"
       FROM organization_memberships m
       JOIN organizations o ON o.id = m.organization_id AND o.deleted_at IS NULL AND o.status = 'ACTIVE'
       LEFT JOIN stations s ON s.organization_id = o.id AND s.deleted_at IS NULL
       LEFT JOIN organization_memberships staff ON staff.organization_id = o.id AND staff.is_active = TRUE
            AND staff.role IN ('MANAGER', 'ACCOUNTANT', 'SUPERVISOR', 'ATTENDANT')
       WHERE m.user_id = $1 AND m.is_active = TRUE`,
      [user.id],
    );
    return { panel: 'BUSINESS', metrics: result.rows[0] };
  }
}
