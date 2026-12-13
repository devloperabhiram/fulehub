export type PlatformRole = 'SUPER_ADMIN' | 'DEVELOPER' | 'ADMIN' | null;
export type OrganizationRole = 'OWNER' | 'MANAGER' | 'ACCOUNTANT' | 'SUPERVISOR' | 'ATTENDANT' | 'FLEET_CUSTOMER' | 'CUSTOMER';

export interface Membership {
  organizationId: string;
  organizationName: string;
  role: OrganizationRole;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  firebaseLinked?: boolean;
  emailVerified?: boolean;
  phone?: string | null;
  designation?: string | null;
  department?: string | null;
  mfaEnabled?: boolean;
  lastLoginAt?: string | null;
  platformRole: PlatformRole;
  adminCategory: string | null;
  adminPermissions: string[];
  memberships: Membership[];
  mustChangePassword: boolean;
}

export interface ApiError {
  message?: string | string[];
  statusCode?: number;
}
