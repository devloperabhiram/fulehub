export type PlatformRole = 'SUPER_ADMIN' | 'DEVELOPER' | 'ADMIN';
export type OrganizationRole = 'OWNER' | 'MANAGER' | 'ACCOUNTANT' | 'SUPERVISOR' | 'ATTENDANT' | 'FLEET_CUSTOMER' | 'CUSTOMER';

export interface RequestUser {
  id: string;
  email: string;
  fullName: string;
  platformRole: PlatformRole | null;
  adminCategory: string | null;
  adminPermissions: string[];
  tokenVersion: number;
  memberships: Array<{ organizationId: string; organizationName: string; role: OrganizationRole }>;
}
