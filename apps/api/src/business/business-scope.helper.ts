import { ForbiddenException, Injectable } from '@nestjs/common';
import { OrganizationRole, RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class BusinessScopeHelper {
  resolveOrganizationContext(user: RequestUser, requestedOrgId?: string): { organizationId: string; role: OrganizationRole } {
    if (!user.memberships.length) {
      throw new ForbiddenException('Your account does not belong to an active fuel retail organisation.');
    }
    if (requestedOrgId) {
      const match = user.memberships.find((m) => m.organizationId === requestedOrgId);
      if (!match) {
        throw new ForbiddenException('You do not have access to this organisation.');
      }
      return { organizationId: match.organizationId, role: match.role };
    }
    return { organizationId: user.memberships[0].organizationId, role: user.memberships[0].role };
  }

  requireOrgRoles(role: OrganizationRole, allowed: OrganizationRole[], action: string): void {
    if (!allowed.includes(role)) {
      throw new ForbiddenException(`Role "${role}" is not permitted to ${action}.`);
    }
  }

  async verifyStationInOrg(database: DatabaseService, organizationId: string, stationId: string): Promise<void> {
    const res = await database.query<{ id: string }>(
      'SELECT id FROM stations WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL',
      [stationId, organizationId],
    );
    if (!res.rowCount) {
      throw new ForbiddenException('Station does not belong to your organisation.');
    }
  }
}
