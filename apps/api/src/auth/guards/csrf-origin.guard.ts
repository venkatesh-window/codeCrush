import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { AppEnv } from '../../config/env.validation';

@Injectable()
export class CsrfOriginGuard implements CanActivate {
  private readonly allowedOrigins: Set<string>;

  constructor(@Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>) {
    const origins = this.config
      .get('CORS_ORIGIN', { infer: true })
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    this.allowedOrigins = new Set(origins);
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const originHeader = request.headers['origin'];
    const refererHeader = request.headers['referer'];
    const secFetchSite = request.headers['sec-fetch-site'];

    if (typeof originHeader === 'string' && originHeader.length > 0) {
      if (!this.allowedOrigins.has(originHeader)) {
        throw new ForbiddenException('Cross-origin cookie request rejected');
      }
      return true;
    }

    if (typeof refererHeader === 'string' && refererHeader.length > 0) {
      try {
        const refererOrigin = new URL(refererHeader).origin;
        if (!this.allowedOrigins.has(refererOrigin)) {
          throw new ForbiddenException('Cross-origin cookie request rejected');
        }
        return true;
      } catch {
        throw new ForbiddenException('Invalid request referer header');
      }
    }

    if (secFetchSite === 'cross-site') {
      throw new ForbiddenException('Cross-site cookie request rejected');
    }

    return true;
  }
}
