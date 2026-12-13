import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GLOBAL_ROLES_KEY } from './global-roles.decorator';
import { RequestUser } from './types';

@Injectable()
export class GlobalRolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[]>(GLOBAL_ROLES_KEY, [
      context.getHandler(), context.getClass(),
    ]);
    if (!roles?.length) return true;
    const request = context.switchToHttp().getRequest<{ user?: RequestUser }>();
    if (!request.user?.platformRole || !roles.includes(request.user.platformRole)) {
      throw new ForbiddenException('You do not have permission to perform this action.');
    }
    return true;
  }
}
