import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsService } from '../permissions.service';
import { PERMISSION_KEY } from '../decorators/require-permission.decorator';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionsService: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.get<string | undefined>(PERMISSION_KEY, context.getHandler());
    if (!required) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('No authenticated user to check permissions for', { errorCode: 'PERMISSION_DENIED' });
    }

    // Composed permission-code + access-scope check now lives in
    // PermissionsService.assertPermission, so controller-level and
    // service-level authorization share one implementation. See
    // PermissionsService for the actual logic -- this guard is now just
    // "resolve the decorator value, then delegate."
    await this.permissionsService.assertPermission(user.id, required);

    return true;
  }
}
