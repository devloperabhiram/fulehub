import { CanActivate, ExecutionContext, Inject, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { DatabaseService } from '../database/database.service';
import { isDatabaseUnavailableError } from './all-exceptions.filter';
import { RequestUser } from './types';

type JwtClaims = jwt.JwtPayload & { sub: string; ver: number };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: RequestUser }>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
    if (!token) throw new UnauthorizedException('Authentication is required.');

    let claims: JwtClaims;
    try {
      claims = jwt.verify(token, this.secret(), {
        issuer: 'fuelverse-api',
        audience: 'fuelverse-web',
        algorithms: ['HS256'],
      }) as JwtClaims;
    } catch {
      throw new UnauthorizedException('Your session is invalid or has expired.');
    }

    let row;
    let memberships;
    try {
      const result = await this.database.query<{
        id: string; email: string; full_name: string; platform_role: RequestUser['platformRole'];
        admin_category: string | null; admin_permissions: string[]; token_version: number; is_active: boolean;
      }>(
        `SELECT id, email, full_name, platform_role, admin_category, admin_permissions, token_version, is_active
         FROM users WHERE id = $1 AND deleted_at IS NULL`,
        [claims.sub],
      );
      row = result.rows[0];
      if (!row || !row.is_active || row.token_version !== claims.ver) {
        throw new UnauthorizedException('This account or session is no longer active.');
      }

      memberships = await this.database.query<{
        organization_id: string; organization_name: string; role: RequestUser['memberships'][number]['role'];
      }>(
        `SELECT m.organization_id, o.name AS organization_name, m.role
         FROM organization_memberships m
         JOIN organizations o ON o.id = m.organization_id
         WHERE m.user_id = $1 AND m.is_active = TRUE AND o.deleted_at IS NULL AND o.status = 'ACTIVE'`,
        [row.id],
      );
    } catch (error) {
      if (isDatabaseUnavailableError(error)) {
        throw new ServiceUnavailableException('Authentication service is temporarily unavailable. Please try again shortly.');
      }
      throw error;
    }

    request.user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      platformRole: row.platform_role,
      adminCategory: row.admin_category,
      adminPermissions: row.admin_permissions ?? [],
      tokenVersion: row.token_version,
      memberships: memberships.rows.map((membership) => ({
        organizationId: membership.organization_id,
        organizationName: membership.organization_name,
        role: membership.role,
      })),
    };
    return true;
  }

  private secret(): string {
    const value = process.env.JWT_SECRET;
    if (!value || value.length < 32) throw new Error('JWT_SECRET must be configured with at least 32 characters.');
    return value;
  }
}
