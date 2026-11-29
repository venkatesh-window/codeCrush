import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { firstValueFrom, isObservable } from 'rxjs';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { ExtensionAuthGuard } from './extension-auth.guard';

@Injectable()
export class JwtOrExtensionAuthGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(ExtensionAuthGuard) private readonly extensionAuthGuard: ExtensionAuthGuard,
    @Inject(JwtAuthGuard) private readonly jwtAuthGuard: JwtAuthGuard,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;
    const match = typeof authHeader === 'string' ? /^Bearer\s+(.+)$/i.exec(authHeader) : null;
    const token = match?.[1]?.trim();

    if (!token) {
      throw new UnauthorizedException('Authentication token is required.');
    }

    const decoded = this.jwtService.decode(token);
    if (
      decoded &&
      typeof decoded === 'object' &&
      (decoded as { type?: unknown }).type === 'extension_access'
    ) {
      return this.extensionAuthGuard.canActivate(context);
    }

    const result = this.jwtAuthGuard.canActivate(context);
    if (typeof result === 'boolean') {
      return result;
    }
    if (isObservable(result)) {
      return firstValueFrom(result);
    }
    return result;
  }
}
