import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedExtensionUser } from '../extension.types';

export const CurrentExtensionUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedExtensionUser => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { extensionUser?: AuthenticatedExtensionUser }>();
    if (!request.extensionUser) {
      throw new Error('CurrentExtensionUser requires an active ExtensionAuthGuard');
    }
    return request.extensionUser;
  },
);
