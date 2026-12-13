import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ADMIN_ONLY_KEY,
  AuthenticatedUser,
  PERMISSIONS_KEY,
} from '../decorators/auth.decorators';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const adminOnly = this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!adminOnly && (!requiredPermissions || requiredPermissions.length === 0)) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthenticatedUser | undefined;

    if (!user || user.userType !== 'ADMIN' || !user.adminId) {
      throw new ForbiddenException('Administrator access required');
    }

    if (user.mfaVerified === false) {
      throw new ForbiddenException('Multi-factor authentication verification required');
    }

    if (requiredPermissions && requiredPermissions.length > 0) {
      const userPerms = new Set(user.permissions ?? []);
      const hasAll = requiredPermissions.every((p) => userPerms.has(p));
      if (!hasAll) {
        throw new ForbiddenException('Insufficient permissions for this action');
      }
    }

    return true;
  }
}
