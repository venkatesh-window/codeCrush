import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedRequestUser } from '../auth.types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedRequestUser => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedRequestUser }>();
    if (!request.user) {
      throw new Error('CurrentUser decorator requires an active JwtAuthGuard');
    }
    return request.user;
  },
);
