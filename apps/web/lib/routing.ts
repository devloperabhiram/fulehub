import type { OrganizationRole, User } from './types';

export const BUSINESS_ROUTE_BY_ROLE: Record<OrganizationRole, string> = {
  OWNER: '/owner',
  MANAGER: '/manager',
  ACCOUNTANT: '/accountant',
  SUPERVISOR: '/supervisor',
  ATTENDANT: '/attendant',
  FLEET_CUSTOMER: '/fleet',
  CUSTOMER: '/customer',
};

export function homeForUser(user: User): string {
  if (user.platformRole === 'SUPER_ADMIN') return '/super-admin';
  if (user.platformRole === 'DEVELOPER') return '/developer';
  if (user.platformRole === 'ADMIN') return '/admin';
  const primaryRole = user.memberships[0]?.role;
  if (primaryRole && BUSINESS_ROUTE_BY_ROLE[primaryRole]) {
    return BUSINESS_ROUTE_BY_ROLE[primaryRole];
  }
  return '/owner';
}
