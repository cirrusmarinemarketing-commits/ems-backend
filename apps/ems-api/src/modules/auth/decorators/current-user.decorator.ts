import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { User } from '../../user-access/entities/user.entity';

// Reads the User JwtAuthGuard already attached to the request -- a
// controller never re-derives "who is calling" any other way.
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): User => {
  const request = ctx.switchToHttp().getRequest();
  return request.user;
});
