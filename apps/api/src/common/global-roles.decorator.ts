import { SetMetadata } from '@nestjs/common';
import { PlatformRole } from './types';

export const GLOBAL_ROLES_KEY = 'fuelverse:global-roles';
export const GlobalRoles = (...roles: PlatformRole[]) => SetMetadata(GLOBAL_ROLES_KEY, roles);
