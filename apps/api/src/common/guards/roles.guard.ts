import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';
import type { UserRole } from '../../shared/index.js';

type AuthedRequest = { user?: AuthenticatedUser };

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<
      Set<UserRole> | undefined
    >(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!required || required.size === 0) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const role = request.user?.role;
    if (!role || !required.has(role as UserRole)) {
      throw new ForbiddenException('Peran tidak diizinkan untuk aksi ini');
    }
    return true;
  }
}
