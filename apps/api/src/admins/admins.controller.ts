import { Body, Controller, Delete, ForbiddenException, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { GlobalRoles } from '../common/global-roles.decorator';
import { GlobalRolesGuard } from '../common/global-roles.guard';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { AdminsService } from './admins.service';
import { CreateAdminDto, UpdateAdminDto } from './admins.dto';

@Controller('admins')
@UseGuards(JwtAuthGuard, GlobalRolesGuard)
@GlobalRoles('SUPER_ADMIN')
export class AdminsController {
  constructor(
    @Inject(AdminsService) private readonly admins: AdminsService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  @Get('assigned-organizations')
  @GlobalRoles('ADMIN')
  async assignedOrganizations(@CurrentUser() user: RequestUser) {
    if (!user.adminPermissions.includes('organizations.read')) {
      throw new ForbiddenException('Your Admin account does not have organizations.read permission.');
    }
    const result = await this.database.query(
      `SELECT DISTINCT o.id, o.name, o.slug, o.status,
              COUNT(DISTINCT st.id)::int AS "stationCount"
       FROM admin_scopes scope
       JOIN organizations o ON o.id = scope.organization_id AND o.deleted_at IS NULL
       LEFT JOIN stations st ON st.organization_id = o.id AND st.deleted_at IS NULL
       WHERE scope.admin_user_id = $1 AND (scope.station_id IS NULL OR st.id = scope.station_id)
       GROUP BY o.id ORDER BY o.name`,
      [user.id],
    );
    return result.rows;
  }

  @Get('assigned-stations')
  @GlobalRoles('ADMIN')
  async assignedStations(@CurrentUser() user: RequestUser) {
    if (!user.adminPermissions.includes('stations.read')) {
      throw new ForbiddenException('Your Admin account does not have stations.read permission.');
    }
    const result = await this.database.query(
      `SELECT DISTINCT st.id, st.organization_id AS "organizationId", o.name AS "organizationName",
              st.name, st.code, st.status,
              CASE WHEN scope.station_id IS NULL THEN 'ORGANISATION' ELSE 'STATION' END AS "scopeType"
       FROM admin_scopes scope
       JOIN organizations o ON o.id = scope.organization_id AND o.deleted_at IS NULL
       JOIN stations st ON st.organization_id = o.id AND st.deleted_at IS NULL
       WHERE scope.admin_user_id = $1 AND (scope.station_id IS NULL OR st.id = scope.station_id)
       ORDER BY o.name, st.name`,
      [user.id],
    );
    return result.rows;
  }

  @Get('my-operations')
  @GlobalRoles('ADMIN')
  async myOperations(@CurrentUser() user: RequestUser) {
    const scopeOrgs = await this.database.query<{ organization_id: string }>(
      'SELECT DISTINCT organization_id FROM admin_scopes WHERE admin_user_id = $1',
      [user.id],
    );
    const orgIds = scopeOrgs.rows.map((r) => r.organization_id);
    const hasSupport = user.adminPermissions.includes('support.read') || user.adminPermissions.includes('organizations.read');
    const hasBilling = user.adminPermissions.includes('billing.read') || user.adminPermissions.includes('subscriptions.read');

    const [tickets, onboarding, subscriptions, activities] = await Promise.all([
      hasSupport && orgIds.length
        ? this.database
            .query(
              `SELECT id, ticket_code AS "ticketCode", subject, priority, status, created_at AS "createdAt"
               FROM support_tickets WHERE organization_id = ANY($1::uuid[]) ORDER BY created_at DESC LIMIT 20`,
              [orgIds],
            )
            .then((r) => r.rows)
            .catch(() => [])
        : Promise.resolve([]),
      hasSupport
        ? this.database
            .query(
              `SELECT id, organization_name AS "organizationName", owner_email AS "ownerEmail", status, created_at AS "createdAt"
               FROM onboarding_applications ORDER BY created_at DESC LIMIT 15`,
            )
            .then((r) => r.rows)
            .catch(() => [])
        : Promise.resolve([]),
      hasBilling && orgIds.length
        ? this.database
            .query(
              `SELECT s.id, o.name AS "organizationName", sp.name AS "planName", s.status, s.amount::float AS amount, s.current_period_end AS "periodEnd"
               FROM organization_subscriptions s
               JOIN organizations o ON o.id = s.organization_id
               JOIN subscription_plans sp ON sp.id = s.plan_id
               WHERE s.organization_id = ANY($1::uuid[]) ORDER BY s.created_at DESC LIMIT 20`,
              [orgIds],
            )
            .then((r) => r.rows)
            .catch(() => [])
        : Promise.resolve([]),
      this.database
        .query(
          `SELECT id, action, entity_type AS "entityType", created_at AS "createdAt"
           FROM audit_logs WHERE actor_user_id = $1 ORDER BY created_at DESC LIMIT 20`,
          [user.id],
        )
        .then((r) => r.rows)
        .catch(() => []),
    ]);

    return {
      permissions: user.adminPermissions,
      scopedOrganizationCount: orgIds.length,
      tickets,
      onboarding,
      subscriptions,
      activities,
    };
  }

  @Get() list(@Query('includeDeleted') includeDeleted?: string) { return this.admins.list(includeDeleted === 'true'); }
  @Post() create(@Body() dto: CreateAdminDto, @CurrentUser() user: RequestUser) { return this.admins.create(dto, user); }
  @Patch(':id') update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAdminDto, @CurrentUser() user: RequestUser) { return this.admins.update(id, dto, user); }
  @Delete(':id') softDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) { return this.admins.softDelete(id, user); }
  @Post(':id/restore') restore(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) { return this.admins.restore(id, user); }
  @Post(':id/reset-password') resetPassword(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) { return this.admins.resetPassword(id, user); }
}
